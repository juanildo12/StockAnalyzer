'use client';

import { useSession } from 'next-auth/react';
import type { WeeklySummaryResult } from '@/src/lib/market/weeklySummary';
import { buildWeeklyXPost, isWeeklyXPostWindow } from '@/src/lib/market/weeklyXPost';
import AdminXPostBox from '@/components/AdminXPostBox';

const OWNER_EMAIL = 'jferrerasdiaz@gmail.com';

export default function AdminXPostPanel({ data }: { data: WeeklySummaryResult }) {
  const { data: session } = useSession();
  const visible = (session?.user?.email || '').toLowerCase() === OWNER_EMAIL;

  return (
    <AdminXPostBox
      data={data}
      visible={visible}
      isWindow={isWeeklyXPostWindow}
      buildPost={buildWeeklyXPost}
      title="🐦 Publicación para X"
      description="Disponible viernes a domingo de 14:00 a 19:00 ET. Borrador generado desde el resumen semanal, editable antes de publicar; incluye UTM para medir el tráfico desde X."
    />
  );
}
