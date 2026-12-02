import { Suspense } from 'react';
import Page from '@/components/Page';
import Section from '@/components/Section';
import { requireAdminSession } from '@/lib/auth';
import { listContests } from '@/services/contest/contest.service';
import BoxContest from './_components/BoxContest';

function AdminContestsSkeleton() {
  return (
    <div className='bg-white p-6 border border-muted-foreground rounded-md'>
      <div className='flex flex-row justify-between items-center'>
        <h2 className='font-bold text-2xl sm:text-3xl'>Competições</h2>
        <div className='h-12 w-28 rounded-md bg-muted animate-pulse' />
      </div>
      <div className='mt-10 space-y-2'>
        <div className='h-18 w-full rounded-md border bg-muted/40 animate-pulse' />
        <div className='h-18 w-full rounded-md border bg-muted/40 animate-pulse' />
      </div>
    </div>
  );
}

async function AdminContestsLoader() {
  await requireAdminSession();
  const contests = await listContests();

  return <BoxContest contests={contests} />;
}

export default function AdminPage() {
  return (
    <Page className='gap-3'>
      <Section>
        <Suspense fallback={<AdminContestsSkeleton />}>
          <AdminContestsLoader />
        </Suspense>
      </Section>
    </Page>
  );
}
