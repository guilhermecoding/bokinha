import { Suspense } from 'react';
import type { Metadata } from 'next';
import Page from '@/components/Page';
import Section from '@/components/Section';
import ScoreboardPage from '@/components/ScoreboardPage/ScoreBoardPage';

export const metadata: Metadata = {
  title: 'BOKINHA - Placar',
  description: 'Placar detalhado do contest.',
};

function ScoreboardPageSkeleton() {
  return (
    <Page>
      <Section className='flex justify-center'>
        <div className='h-10 w-64 rounded bg-muted animate-pulse' />
      </Section>
      <Section className='mt-4'>
        <div className='h-64 w-full rounded bg-white border border-gray-300 animate-pulse' />
      </Section>
    </Page>
  );
}

export default function AdminScoreboardRoutePage({
  params,
}: {
  params: Promise<{ slug_contest: string }>;
}) {
  return (
    <Suspense fallback={<ScoreboardPageSkeleton />}>
      <ScoreboardPage params={params} role='ADMIN' />
    </Suspense>
  );
}
