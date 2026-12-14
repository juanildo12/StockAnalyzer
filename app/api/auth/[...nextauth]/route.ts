import NextAuth, { NextAuthOptions } from "next-auth";
import GoogleProvider from "next-auth/providers/google";
import CredentialsProvider from "next-auth/providers/credentials";
import { prisma } from "@/src/lib/prisma";
import { resolvePlan, getManualGrant } from "@/src/lib/plan";
import { isAdminEmail } from "@/src/lib/admin";
import { getSubscriptionByEmail, saveSubscription } from "@/src/lib/payments/subscriptionStore";
import { getPasswordHash } from "@/src/lib/auth/credentialStore";
import { verifyPassword } from "@/src/lib/auth/password";

export const authOptions: NextAuthOptions = {
  providers: [
    CredentialsProvider({
      id: "credentials",
      name: "Email y contraseña",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Contraseña", type: "password" },
      },
      async authorize(credentials) {
        const email = String(credentials?.email || "").trim().toLowerCase();
        const password = String(credentials?.password || "");
        if (!email || !password) return null;
        const stored = await getPasswordHash(email);
        if (!stored) return null;
        if (!verifyPassword(password, stored)) return null;
        try {
          const dbUser = await prisma.users.findUnique({
            where: { email },
            select: { id: true, email: true, name: true, image: true },
          });
          if (dbUser) return { id: dbUser.id, email: dbUser.email, name: dbUser.name, image: dbUser.image };
        } catch (err) {
          console.error("[Auth] credentials lookup failed:", err);
        }
        // Sin DB disponible, permitimos la sesión con el email como identidad.
        return { id: email, email, name: email.split("@")[0] };
      },
    }),
    GoogleProvider({
      clientId: process.env.GOOGLE_CLIENT_ID || "",
      clientSecret: process.env.GOOGLE_CLIENT_SECRET || "",
      authorization: {
        params: {
          prompt: "select_account",
          access_type: "offline",
        },
      },
    }),
  ],
  session: {
    strategy: "jwt",
  },

  callbacks: {
    async signIn({ user, account }) {
      if (!user.email) return false;

      if (!process.env.DATABASE_URL) return true;

      try {
        await prisma.users.upsert({
          where: { email: user.email },
          update: {
            name: user.name,
            image: user.image,
            ...(account?.provider && account.provider !== "credentials" ? { emailVerified: new Date() } : {}),
          },
          create: {
            id: user.id!,
            email: user.email,
            name: user.name,
            image: user.image,
            emailVerified: new Date(),
          },
        });

        if (account && account.provider !== "credentials" && account.providerAccountId) {
          const dbUser = await prisma.users.findUnique({
            where: { email: user.email },
            select: { id: true },
          });

          await prisma.accounts.upsert({
            where: {
              provider_providerAccountId: {
                provider: account.provider,
                providerAccountId: account.providerAccountId,
              },
            },
            update: {
              access_token: account.access_token,
              refresh_token: account.refresh_token,
              expires_at: account.expires_at,
            },
            create: {
              userId: dbUser?.id || user.id!,
              type: account.type,
              provider: account.provider,
              providerAccountId: account.providerAccountId,
              access_token: account.access_token,
              refresh_token: account.refresh_token,
              expires_at: account.expires_at,
              token_type: account.token_type,
              scope: account.scope,
              id_token: account.id_token,
              session_state: account.session_state,
            },
          });

          if (dbUser) {
            await prisma.subscriptions.upsert({
              where: { userId: dbUser.id },
              update: {},
              create: {
                userId: dbUser.id,
                plan: "free",
                status: "active",
              },
            });
          }
        }
      } catch (err) {
        console.error("[Auth] signIn error:", err);
      }

      return true;
    },
    async jwt({ token, user }) {
      try {
        const email = (token.email || user?.email || "").toLowerCase();

        if (isAdminEmail(email)) {
          token.plan = "enterprise";
          return token;
        }

        // DB-based plan (requiere DATABASE_URL en el entorno)
        let dbOk = false;
        const lookupEmail = user?.email ?? token.email;
        if (process.env.DATABASE_URL && typeof lookupEmail === "string" && lookupEmail) {
          try {
            const dbUser = await prisma.users.findUnique({
              where: { email: lookupEmail },
              select: { id: true },
            });
            if (dbUser) {
              const sub = await prisma.subscriptions.findUnique({
                where: { userId: dbUser.id },
                select: { plan: true, status: true, currentPeriodEnd: true },
              });
              const resolved = resolvePlan(sub ?? null);
              // Downgrade lazily cuando un trial ya expiró
              if (sub && resolved.expired) {
                await prisma.subscriptions.update({
                  where: { userId: dbUser.id },
                  data: { plan: 'free', status: 'expired_trial' },
                });
              }
              token.plan = resolved.plan;
              token.trial = resolved.isTrial
                ? { daysLeft: resolved.trialDaysLeft, endsAt: resolved.trialEndsAt }
                : null;
              dbOk = true;
            } else {
              token.plan = "free";
              token.trial = null;
            }
          } catch (err) {
            console.error("[Auth] DB read failed, falling back:", err);
          }
        }

        if (!dbOk && typeof lookupEmail === "string" && lookupEmail) {
          try {
            const stored = await getSubscriptionByEmail(lookupEmail);
            if (stored) {
              const resolved = resolvePlan(stored);
              if (resolved.expired) {
                await saveSubscription({
                  ...stored,
                  plan: 'free',
                  status: resolved.status === 'canceling' ? 'canceled' : resolved.status === 'expired' ? 'expired' : 'expired_trial',
                  updatedAt: new Date(),
                });
              }
              token.plan = resolved.plan;
              token.trial = resolved.isTrial
                ? { daysLeft: resolved.trialDaysLeft, endsAt: resolved.trialEndsAt }
                : null;
              dbOk = true;
            }
          } catch (err) {
            console.error("[Auth] Redis subscription read failed:", err);
          }
        }

        // Fallback sin DB: grants manuales en código (trial por tiempo)
        if (!dbOk) {
          const grant = getManualGrant(email);
          if (grant) {
            const startTs = typeof token.trialStart === "number" ? token.trialStart : Date.now();
            token.trialStart = startTs;
            const endMs = startTs + grant.trialDays * 86400000;
            if (endMs > Date.now()) {
              token.plan = grant.plan;
              token.trial = {
                daysLeft: Math.max(1, Math.ceil((endMs - Date.now()) / 86400000)),
                endsAt: new Date(endMs).toISOString(),
              };
            } else {
              token.plan = "free";
              token.trial = null;
            }
          } else {
            token.plan = token.plan || "free";
          }
        }
      } catch (err) {
        console.error("[Auth] jwt error:", err);
        token.plan = token.plan || "free";
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = token.sub as string;
        (session.user as any).plan = token.plan ?? "free";
        (session.user as any).trial = token.trial ?? null;
      }
      return session;
    },
  },
};

const handler = NextAuth(authOptions);

export { handler as GET, handler as POST };
