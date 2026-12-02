'use client';

import Link from 'next/link';
import { IconExternalLink } from '@tabler/icons-react';
import BoxContainer from '@/components/BoxContainer';
import {
  useScoreboardStream,
  type ScoreboardConnectionStatus,
} from '@/hooks/use-scoreboard-stream';
import type { ScoreboardEntryDTO } from '@/services/scoreboard/scoreboard.type';

function medalColorForIndex(idx: number) {
  if (idx === 0) return '#D4AF37'; // ouro
  if (idx === 1) return '#C0C0C0'; // prata
  if (idx === 2) return '#CD7F32'; // bronze
  return undefined;
}

function statusIndicator(status: ScoreboardConnectionStatus) {
  switch (status) {
    case 'live':
      return { label: 'Ao vivo', dotClass: 'bg-green-500' };
    case 'reconnecting':
      return { label: 'Reconectando…', dotClass: 'bg-amber-500 animate-pulse' };
    case 'paused':
      return { label: 'Pausado', dotClass: 'bg-gray-400' };
    default:
      return { label: 'Conectando…', dotClass: 'bg-blue-500 animate-pulse' };
  }
}

export default function ContainerScoreboard({
  contestId,
  slug,
  initialScoreboard,
  initialVersion,
}: {
  contestId: string;
  slug: string;
  initialScoreboard: ScoreboardEntryDTO[];
  initialVersion: string;
}) {
  const { scoreboard, connectionStatus } = useScoreboardStream({
    contestId,
    initialQuestions: [],
    initialScoreboard,
    initialVersion,
  });

  const indicator = statusIndicator(connectionStatus);

  return (
    <BoxContainer className='w-full rounded-3xl flex flex-col'>
      <div className='w-full flex flex-col gap-2 justify-between items-center px-4 py-2'>
        <Link
          className='text-muted-foreground text-lg flex items-center'
          href={`/team/${slug}/score`}
          target='_blank'
          rel='noopener noreferrer'
        >
          Placar
          <IconExternalLink className='ml-2 w-5 h-5' />
        </Link>
        <span className='inline-flex items-center gap-1.5 text-xs text-muted-foreground'>
          <span className={`inline-block h-2 w-2 rounded-full ${indicator.dotClass}`} />
          {indicator.label}
        </span>
      </div>

      {/* área scrollable com altura máxima */}
      <div className='w-full overflow-auto p-4 max-h-[60vh]'>
        {scoreboard.length === 0 ? (
          <div className='text-muted-foreground'>Nenhum participante</div>
        ) : (
          <div className='w-full text-left space-y-5'>
            {scoreboard.map((row, idx) => {
              const color = medalColorForIndex(idx);
              return (
                <div
                  key={row.user.id}
                  className='border-t pt-5 flex flex-row gap-3 items-center'
                >
                  <div className='py-2 font-medium text-center text-4xl text-muted-foreground'>
                    {color ? (
                      <span
                        className='inline-flex items-center justify-center w-12 h-12 text-white rounded-full shadow'
                        style={{ backgroundColor: color }}
                      >
                        {idx + 1}
                      </span>
                    ) : (
                      <span className='inline-flex items-center justify-center w-12 h-12 text-muted-foreground rounded-full'>
                        {idx + 1}
                      </span>
                    )}
                  </div>

                  <div className='flex flex-col'>
                    <div className='text-lg'>{row.user.name}</div>
                    <div className='text-sm text-muted-foreground'>
                      Turma {row.user.schoolClass ?? '—'}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </BoxContainer>
  );
}
