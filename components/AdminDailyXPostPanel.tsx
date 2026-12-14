'use client';

import { useSession } from 'next-auth/react';
import type { DailySummaryResult } from '@/src/lib/market/dailySummary';
import { buildDailyXPost, isDailyXPostWindow } from '@/src/lib/market/dailyXPost';
import AdminXPostBox from '@/components/AdminXPostBox';

const OWNER_EMAIL = 'jferrerasdiaz@gmail.com';

export default function AdminDailyXPostPanel({ data }: { data: DailySummaryResult }) {
  const { data: session } = useSession();
  const visible = (session?.user?.email || '').toLowerCase() === OWNER_EMAIL;

  return (
    <AdminXPostBox
      data={data}
      visible={visible}
      isWindow={isDailyXPostWindow}
      buildPost={buildDailyXPost}
      title="🐦 Publicación para X · cierre"
      description="Disponible de 14:00 a 19:00 ET entre semana. Borrador editable con UTM para medir el tráfico desde X."
    />
  );
}
