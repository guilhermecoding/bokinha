'use client';

import dynamic from 'next/dynamic';

const RegressiveTimerClient = dynamic(
  () => import('./components/RegressiveTimerClient'),
  { ssr: false }
);

export default function RegressiveTimer({
  startDate,
  clockOffsetMs = 0,
  onTimeExpired,
}: {
  startDate: Date | string;
  clockOffsetMs?: number;
  onTimeExpired?: () => void;
}) {
  return (
    <RegressiveTimerClient
      startDate={startDate}
      clockOffsetMs={clockOffsetMs}
      onTimeExpired={onTimeExpired}
    />
  );
}