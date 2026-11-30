-- CreateTable
CREATE TABLE "users" (
    "id" TEXT NOT NULL,
    "name" TEXT,
    "email" TEXT,
    "email_verified" TIMESTAMP(3),
    "image" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "accounts" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "provider_account_id" TEXT NOT NULL,
    "refresh_token" TEXT,
    "access_token" TEXT,
    "expires_at" INTEGER,
    "token_type" TEXT,
    "scope" TEXT,
    "id_token" TEXT,
    "session_state" TEXT,

    CONSTRAINT "accounts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sessions" (
    "id" TEXT NOT NULL,
    "session_token" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "expires" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "verification_tokens" (
    "identifier" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "expires" TIMESTAMP(3) NOT NULL
);

-- CreateTable
CREATE TABLE "watchlists" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "symbol" TEXT NOT NULL,
    "alert_price" DECIMAL(10,2),
    "alert_type" TEXT NOT NULL DEFAULT 'above',
    "notes" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "watchlists_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "portfolios" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "symbol" TEXT NOT NULL,
    "shares" DECIMAL(10,4) NOT NULL,
    "purchase_price" DECIMAL(10,2) NOT NULL,
    "purchase_date" TIMESTAMP(3),
    "notes" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "portfolios_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "alerts" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "symbol" TEXT NOT NULL,
    "alert_type" TEXT NOT NULL,
    "target_value" DECIMAL(10,2),
    "current_value" DECIMAL(10,2),
    "status" TEXT NOT NULL DEFAULT 'active',
    "triggered_at" TIMESTAMP(3),
    "message" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "alerts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "subscriptions" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "stripe_customer_id" TEXT,
    "stripe_subscription_id" TEXT,
    "plan" TEXT NOT NULL DEFAULT 'free',
    "status" TEXT NOT NULL DEFAULT 'active',
    "current_period_start" TIMESTAMP(3),
    "current_period_end" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "subscriptions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "stock_daily" (
    "symbol" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "open" DECIMAL(10,2),
    "high" DECIMAL(10,2),
    "low" DECIMAL(10,2),
    "close" DECIMAL(10,2),
    "volume" BIGINT,
    "change_pct" DECIMAL(6,2),

    CONSTRAINT "stock_daily_pkey" PRIMARY KEY ("symbol","date")
);

-- CreateTable
CREATE TABLE "stock_fundamentals" (
    "symbol" TEXT NOT NULL,
    "name" TEXT,
    "sector" TEXT,
    "industry" TEXT,
    "market_cap" BIGINT,
    "pe_ratio" DECIMAL(8,2),
    "peg_ratio" DECIMAL(8,2),
    "price_to_book" DECIMAL(8,2),
    "dividend_yield" DECIMAL(6,4),
    "roe" DECIMAL(6,2),
    "profit_margin" DECIMAL(6,2),
    "revenue_growth" DECIMAL(6,2),
    "earnings_growth" DECIMAL(6,2),
    "debt_to_equity" DECIMAL(8,2),
    "fifty_two_week_high" DECIMAL(10,2),
    "fifty_two_week_low" DECIMAL(10,2),
    "avg_volume" BIGINT,
    "current_price" DECIMAL(10,2),
    "change_pct" DECIMAL(6,2),
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "stock_fundamentals_pkey" PRIMARY KEY ("symbol")
);

-- CreateTable
CREATE TABLE "screener_results" (
    "id" TEXT NOT NULL,
    "screener_type" TEXT NOT NULL,
    "symbol" TEXT NOT NULL,
    "score" INTEGER NOT NULL,
    "rank" INTEGER NOT NULL,
    "components" JSONB,
    "levels" JSONB,
    "reasons" JSONB,
    "computed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "screener_results_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "morning_briefings" (
    "id" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "picks" JSONB NOT NULL,
    "market_context" JSONB,
    "summary" JSONB,
    "computed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "morning_briefings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "signal_history" (
    "id" TEXT NOT NULL,
    "symbol" TEXT NOT NULL,
    "signal_type" TEXT NOT NULL,
    "score" INTEGER,
    "entry_price" DECIMAL(10,2),
    "target_price" DECIMAL(10,2),
    "stop_price" DECIMAL(10,2),
    "outcome" TEXT,
    "outcome_price" DECIMAL(10,2),
    "outcome_date" DATE,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "signal_history_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "job_runs" (
    "id" TEXT NOT NULL,
    "job_type" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'running',
    "started_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completed_at" TIMESTAMP(3),
    "error" TEXT,
    "result" JSONB,

    CONSTRAINT "job_runs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "smart_alerts" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "symbol" TEXT NOT NULL,
    "score" INTEGER NOT NULL,
    "grade" TEXT NOT NULL,
    "entry" DECIMAL(10,2) NOT NULL,
    "stop_loss" DECIMAL(10,2) NOT NULL,
    "tp1" DECIMAL(10,2) NOT NULL,
    "tp2" DECIMAL(10,2) NOT NULL,
    "risk_reward" DECIMAL(5,2) NOT NULL,
    "confidence" INTEGER NOT NULL,
    "risk_level" TEXT NOT NULL,
    "trade_time" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "top_factors" JSONB NOT NULL,
    "warnings" JSONB NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'active',
    "expires_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "smart_alerts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "share_log" (
    "id" TEXT NOT NULL,
    "alert_id" TEXT NOT NULL,
    "symbol" TEXT NOT NULL,
    "platform" TEXT NOT NULL,
    "post_id" TEXT,
    "post_url" TEXT,
    "success" BOOLEAN NOT NULL DEFAULT false,
    "error" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "share_log_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_settings" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "email_alerts" BOOLEAN NOT NULL DEFAULT true,
    "breakout_alerts" BOOLEAN NOT NULL DEFAULT true,
    "price_alerts" BOOLEAN NOT NULL DEFAULT true,
    "morning_briefing" BOOLEAN NOT NULL DEFAULT true,
    "alert_frequency" TEXT NOT NULL DEFAULT 'realtime',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "user_settings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notifications" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "data" JSONB,
    "read" BOOLEAN NOT NULL DEFAULT false,
    "sent_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "trade_journal" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "source" TEXT NOT NULL DEFAULT 'trade-picks',
    "symbol" TEXT NOT NULL,
    "direction" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "outcome" TEXT,
    "entry_date" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "entry_price" DECIMAL(10,4),
    "qty" INTEGER NOT NULL DEFAULT 1,
    "contract_strike" DECIMAL(10,2),
    "contract_expiry" TIMESTAMP(3),
    "contract_type" TEXT,
    "premium" DECIMAL(10,4),
    "target" DECIMAL(10,2),
    "stop" DECIMAL(10,2),
    "risk_reward" DECIMAL(6,2),
    "exit_date" TIMESTAMP(3),
    "exit_price" DECIMAL(10,4),
    "pnl_usd" DECIMAL(12,2),
    "pnl_r" DECIMAL(6,2),
    "fees" DECIMAL(10,2) DEFAULT 0,
    "notes" TEXT,
    "tags" JSONB,
    "pick_snapshot" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "trade_journal_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "accounts_provider_provider_account_id_key" ON "accounts"("provider", "provider_account_id");

-- CreateIndex
CREATE UNIQUE INDEX "sessions_session_token_key" ON "sessions"("session_token");

-- CreateIndex
CREATE UNIQUE INDEX "verification_tokens_token_key" ON "verification_tokens"("token");

-- CreateIndex
CREATE UNIQUE INDEX "verification_tokens_identifier_token_key" ON "verification_tokens"("identifier", "token");

-- CreateIndex
CREATE UNIQUE INDEX "watchlists_user_id_symbol_key" ON "watchlists"("user_id", "symbol");

-- CreateIndex
CREATE UNIQUE INDEX "subscriptions_user_id_key" ON "subscriptions"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "subscriptions_stripe_customer_id_key" ON "subscriptions"("stripe_customer_id");

-- CreateIndex
CREATE UNIQUE INDEX "subscriptions_stripe_subscription_id_key" ON "subscriptions"("stripe_subscription_id");

-- CreateIndex
CREATE INDEX "screener_results_screener_type_computed_at_idx" ON "screener_results"("screener_type", "computed_at" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "screener_results_screener_type_symbol_computed_at_key" ON "screener_results"("screener_type", "symbol", "computed_at");

-- CreateIndex
CREATE UNIQUE INDEX "morning_briefings_date_key" ON "morning_briefings"("date");

-- CreateIndex
CREATE INDEX "signal_history_symbol_created_at_idx" ON "signal_history"("symbol", "created_at" DESC);

-- CreateIndex
CREATE INDEX "job_runs_job_type_started_at_idx" ON "job_runs"("job_type", "started_at" DESC);

-- CreateIndex
CREATE INDEX "smart_alerts_user_id_created_at_idx" ON "smart_alerts"("user_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "smart_alerts_symbol_status_idx" ON "smart_alerts"("symbol", "status");

-- CreateIndex
CREATE INDEX "share_log_alert_id_idx" ON "share_log"("alert_id");

-- CreateIndex
CREATE INDEX "share_log_platform_created_at_idx" ON "share_log"("platform", "created_at" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "user_settings_user_id_key" ON "user_settings"("user_id");

-- CreateIndex
CREATE INDEX "notifications_user_id_created_at_idx" ON "notifications"("user_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "trade_journal_user_id_status_idx" ON "trade_journal"("user_id", "status");

-- CreateIndex
CREATE INDEX "trade_journal_user_id_entry_date_idx" ON "trade_journal"("user_id", "entry_date");

-- CreateIndex
CREATE INDEX "trade_journal_user_id_symbol_idx" ON "trade_journal"("user_id", "symbol");

-- AddForeignKey
ALTER TABLE "accounts" ADD CONSTRAINT "accounts_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "watchlists" ADD CONSTRAINT "watchlists_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "portfolios" ADD CONSTRAINT "portfolios_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "alerts" ADD CONSTRAINT "alerts_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "subscriptions" ADD CONSTRAINT "subscriptions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "smart_alerts" ADD CONSTRAINT "smart_alerts_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_settings" ADD CONSTRAINT "user_settings_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trade_journal" ADD CONSTRAINT "trade_journal_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
