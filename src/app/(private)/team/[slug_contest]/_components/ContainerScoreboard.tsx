'use client';

import { useEffect, useMemo } from 'react';
import Link from 'next/link';
import { IconExternalLink } from '@tabler/icons-react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import BoxContainer from '@/components/BoxContainer';
import { useRankChanges } from '@/hooks/use-rank-changes';
import type { ScoreboardConnectionStatus } from '@/hooks/use-scoreboard-stream';
import { cn } from '@/lib/utils';
import type { ScoreboardEntryDTO } from '@/services/scoreboard/scoreboard.type';
import { useTeamContestStream } from './TeamContestStreamContext';

const ROW_LAYOUT_TRANSITION = {
  layout: {
    type: 'spring' as const,
    stiffness: 320,
    damping: 32,
    mass: 0.9,
  },
};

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
  slug,
  initialScoreboard,
  initialVersion,
}: {
  contestId?: string;
  slug: string;
  initialScoreboard: ScoreboardEntryDTO[];
  initialVersion: string;
}) {
  const streamCtx = useTeamContestStream();
  const registerVersion = streamCtx?.registerInitialScoreboardVersion;

  useEffect(() => {
    registerVersion?.(initialVersion);
  }, [registerVersion, initialVersion]);

  const scoreboard = streamCtx?.scoreboard ?? initialScoreboard;
  const connectionStatus = streamCtx?.connectionStatus ?? 'connecting';
  const liveSlug = streamCtx?.contestSlug || slug;

  const orderedUserIds = useMemo(
    () => scoreboard.map((entry) => entry.user.id),
    [scoreboard]
  );

  const rankChanges = useRankChanges(orderedUserIds);

  const indicator = statusIndicator(connectionStatus);

  return (
    <BoxContainer className='w-full rounded-3xl flex flex-col'>
      <div className='w-full flex flex-col gap-2 justify-between items-center px-4 py-2'>
        <Link
          className='text-muted-foreground text-lg flex items-center'
          href={`/team/${liveSlug}/score`}
          target='_blank'
          rel='noopener noreferrer'
        >
          Placar
          <IconExternalLink className='ml-2 w-5 h-5' />
        </Link>
        <span className='inline-flex items-center gap-1.5 text-xs text-muted-foreground'>
          <span
            className={`inline-block h-2 w-2 rounded-full ${indicator.dotClass}`}
          />
          {indicator.label}
        </span>
      </div>

      {/* área scrollable com altura máxima */}
      <div className='w-full overflow-auto p-4 max-h-[60vh]'>
        {scoreboard.length === 0 ? (
          <div className='text-muted-foreground'>Nenhum participante</div>
        ) : (
          <MotionConfig reducedMotion='user'>
            <div className='w-full text-left space-y-2'>
              {scoreboard.map((row, idx) => {
                const color = medalColorForIndex(idx);
                const change = rankChanges[row.user.id];
                const isMovingUp = change?.direction === 'up';
                const isMovingDown = change?.direction === 'down';

                return (
                  <motion.div
                    key={row.user.id}
                    layout='position'
                    transition={ROW_LAYOUT_TRANSITION}
                    className={cn(
                      'relative rounded-xl px-2 border-t pt-4 pb-2 flex flex-row gap-3 items-center transition-colors duration-700',
                      isMovingUp
                        ? 'z-20 bg-emerald-50 shadow-sm'
                        : isMovingDown
                          ? 'z-0 bg-amber-50/40'
                          : 'z-10 bg-white'
                    )}
                  >
                    <div className='py-1 font-medium text-center text-4xl text-muted-foreground'>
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

                    <div className='flex flex-col min-w-0'>
                      <div className='text-lg truncate'>{row.user.name}</div>
                      <div className='text-sm text-muted-foreground'>
                        Turma {row.user.schoolClass ?? '—'}
                      </div>
                    </div>

                    <div className='ml-auto shrink-0'>
                      <AnimatePresence mode='popLayout'>
                        {change && (
                          <motion.span
                            key={`${change.direction}-${change.delta}`}
                            initial={{ opacity: 0, scale: 0.75, y: 4 }}
                            animate={{ opacity: 1, scale: 1, y: 0 }}
                            exit={{ opacity: 0, scale: 0.75, y: -4 }}
                            transition={{ duration: 0.2 }}
                            className={cn(
                              'inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold leading-none',
                              isMovingUp
                                ? 'bg-emerald-100 text-emerald-700'
                                : 'bg-rose-100 text-rose-600'
                            )}
                          >
                            {isMovingUp
                              ? `▲ +${change.delta}`
                              : `▼ ${Math.abs(change.delta)}`}
                          </motion.span>
                        )}
                      </AnimatePresence>
                    </div>
                  </motion.div>
                );
              })}
            </div>
          </MotionConfig>
        )}
      </div>
    </BoxContainer>
  );
}
