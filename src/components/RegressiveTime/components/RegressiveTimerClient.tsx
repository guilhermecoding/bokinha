'use client';

import { useCallback } from 'react';
import { useRouter } from 'next/navigation';
import Page from '../../Page';
import Section from '../../Section';
import RegressiveTimerContent from './RegressiveTimerContent';

export default function RegressiveTimerClient({
  startDate,
  clockOffsetMs = 0,
  onTimeExpired,
}: {
  startDate: Date | string;
  clockOffsetMs?: number;
  onTimeExpired?: () => void;
}) {
  const router = useRouter();
  const handleExpired = useCallback(() => {
    if (onTimeExpired) {
      onTimeExpired();
      return;
    }
    router.refresh();
  }, [onTimeExpired, router]);

  return (
    <Page>
      <Section className='h-[80vh] flex flex-col justify-center items-center gap-8'>
        <h1 className='font-bold text-muted-foreground text-3xl'>
          Iniciando em...
        </h1>

        <RegressiveTimerContent
          startDate={startDate}
          clockOffsetMs={clockOffsetMs}
          onTimeExpired={handleExpired}
        />
      </Section>
    </Page>
  );
}
