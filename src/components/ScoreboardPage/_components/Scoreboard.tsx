'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import Balloon from '@/components/Balloon';
import DialogUndoSolvedQuestion, {
  type UndoSolvedQuestionTarget,
} from '@/components/DialogUndoSolvedQuestion';
import Section from '@/components/Section';
import { useRankChanges } from '@/hooks/use-rank-changes';
import {
  useScoreboardStream,
  type ScoreboardConnectionStatus,
} from '@/hooks/use-scoreboard-stream';
import { cn } from '@/lib/utils';
import type { ContestScheduleSnapshotDTO } from '@/services/contest/contest.type';
import type { QuestionDTO } from '@/services/question/question.type';
import type {
  ScoreboardEntryDTO,
  ScoreboardSolvedItemDTO,
} from '@/services/scoreboard/scoreboard.type';

const ROW_LAYOUT_TRANSITION = {
  layout: {
    type: 'spring' as const,
    stiffness: 320,
    damping: 32,
    mass: 0.9,
  },
};

function statusBadge(status: ScoreboardConnectionStatus) {
  switch (status) {
    case 'live':
      return {
        label: 'Ao vivo',
        dotClass: 'bg-green-500',
      };
    case 'reconnecting':
      return {
        label: 'Reconectando…',
        dotClass: 'bg-amber-500 animate-pulse',
      };
    case 'paused':
      return {
        label: 'Pausado',
        dotClass: 'bg-gray-400',
      };
    default:
      return {
        label: 'Conectando…',
        dotClass: 'bg-blue-500 animate-pulse',
      };
  }
}

export default function Scoreboard({
  contestId,
  initialContestName,
  initialContestSlug,
  initialScheduleVersion,
  role,
  initialQuestions,
  initialScoreboard,
  initialVersion,
}: {
  contestId: string;
  initialContestName: string;
  initialContestSlug: string;
  initialScheduleVersion: string;
  role: 'ADMIN' | 'STUDENT';
  initialQuestions: QuestionDTO[];
  initialScoreboard: ScoreboardEntryDTO[];
  initialVersion: string;
}) {
  const router = useRouter();
  const currentSlugRef = useRef(initialContestSlug);
  const [openUndo, setOpenUndo] = useState(false);
  const [undoTarget, setUndoTarget] =
    useState<UndoSolvedQuestionTarget | null>(null);

  useEffect(() => {
    currentSlugRef.current = initialContestSlug;
  }, [initialContestSlug]);

  const handleScheduleChange = useCallback(
    (next: ContestScheduleSnapshotDTO) => {
      if (next.slug && next.slug !== currentSlugRef.current) {
        currentSlugRef.current = next.slug;
        const target =
          role === 'ADMIN'
            ? `/admin/contest/${next.slug}/score`
            : `/team/${next.slug}/score`;
        router.replace(target);
      }
    },
    [role, router]
  );

  const {
    questions: questionsState,
    scoreboard,
    schedule,
    connectionStatus,
    lastUpdate,
    applyLocalUnsolve,
  } = useScoreboardStream({
    contestId,
    initialQuestions,
    initialScoreboard,
    initialVersion,
    initialScheduleVersion,
    onScheduleChange: handleScheduleChange,
  });

  const contestName = schedule?.name ?? initialContestName;

  const orderedUserIds = useMemo(
    () => scoreboard.map((entry) => entry.user.id),
    [scoreboard]
  );

  const rankChanges = useRankChanges(orderedUserIds);

  const questions = useMemo(() => {
    return questionsState
      .slice()
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  }, [questionsState]);

  const badge = statusBadge(connectionStatus);

  return (
    <>
      <Section className='flex justify-center'>
        <h1 className='font-bold text-4xl text-gray-800'>{contestName}</h1>
      </Section>

      <Section className='mt-4'>
        <MotionConfig reducedMotion='user'>
          <Table className='bg-white border border-gray-400 text-lg border-separate border-spacing-0'>
        <TableCaption>
          <span className='inline-flex flex-wrap items-center justify-center gap-3'>
            <span className='inline-flex items-center gap-1.5 font-medium'>
              <span
                className={`inline-block h-2 w-2 rounded-full ${badge.dotClass}`}
              />
              {badge.label}
            </span>
            <span>• Última atualização: {lastUpdate ?? '—'}</span>
            {role === 'ADMIN' && (
              <span>• Clique em um balão para desfazer confirmação</span>
            )}
          </span>
        </TableCaption>

        <TableHeader>
          <TableRow className='bg-purple-900 hover:bg-purple-900! cursor-default'>
            <TableHead className='min-w-[88px] text-center text-white font-bold'>
              #
            </TableHead>
            <TableHead className='min-w-40 text-left text-white font-bold'>
              Nome
            </TableHead>

            {questions.map((q) => (
              <TableHead
                key={q.id}
                className='min-w-[72px] text-center text-white font-bold'
              >
                {q.order ?? '—'}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>

        <TableBody className='[&_td]:border-b [&_tr:last-child_td]:border-b-0'>
          {scoreboard.length === 0 ? (
            <TableRow>
              <TableCell className='font-medium'>—</TableCell>
              <TableCell>Nenhum participante</TableCell>
              {questions.map((q) => (
                <TableCell key={q.id} className='text-center'>
                  —
                </TableCell>
              ))}
            </TableRow>
          ) : (
            scoreboard.map((entry, idx) => {
              const solvedMap = new Map<string, ScoreboardSolvedItemDTO>(
                (entry.solvedQuestions ?? []).map((s) => [s.questionId, s])
              );
              const change = rankChanges[entry.user.id];
              const isMovingUp = change?.direction === 'up';
              const isMovingDown = change?.direction === 'down';

              return (
                <motion.tr
                  key={entry.user.id}
                  layout='position'
                  transition={ROW_LAYOUT_TRANSITION}
                  data-slot='table-row'
                  className={cn(
                    'relative transition-colors duration-700 hover:bg-muted/50',
                    isMovingUp
                      ? 'z-20 bg-emerald-50 shadow-sm'
                      : isMovingDown
                        ? 'z-0 bg-amber-50/40'
                        : 'z-10 bg-white'
                  )}
                >
                  <TableCell className='font-medium text-center'>
                    <div className='inline-flex items-center justify-center gap-1.5'>
                      <span>{idx + 1}</span>
                      <AnimatePresence mode='popLayout'>
                        {change && (
                          <motion.span
                            key={`${change.direction}-${change.delta}`}
                            initial={{ opacity: 0, scale: 0.75, y: 4 }}
                            animate={{ opacity: 1, scale: 1, y: 0 }}
                            exit={{ opacity: 0, scale: 0.75, y: -4 }}
                            transition={{ duration: 0.2 }}
                            className={cn(
                              'inline-flex items-center rounded-full px-1.5 py-0.5 text-xs font-semibold leading-none',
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
                  </TableCell>
                  <TableCell>{entry.user.name}</TableCell>

                  {questions.map((q) => {
                    const solved = solvedMap.get(q.id);
                    return (
                      <TableCell key={q.id} className='text-center'>
                        <AnimatePresence initial={false}>
                          {solved ? (
                              <motion.div
                                key={solved.id}
                                initial={{ scale: 0.3, opacity: 0 }}
                                animate={{ scale: 1, opacity: 1 }}
                                transition={{
                                  type: 'spring',
                                  stiffness: 420,
                                  damping: 24,
                                }}
                                className='w-full flex justify-center'
                              >
                                {role === 'ADMIN' ? (
                                  <button
                                    type='button'
                                    title='Clique para desfazer confirmação'
                                    aria-label={`Desfazer confirmação da questão ${q.order ?? ''} de ${entry.user.name}`}
                                    onClick={() => {
                                      setUndoTarget({
                                        solvedQuestionId: solved.id,
                                        studentName: entry.user.name,
                                        questionOrder:
                                          solved.order ?? q.order ?? null,
                                        questionTitle:
                                          solved.title ?? q.title ?? null,
                                        balloonColor:
                                          solved.balloonColor ?? q.balloonColor,
                                        balloonDelivered:
                                          solved.balloonDelivered,
                                      });
                                      setOpenUndo(true);
                                    }}
                                    className='inline-flex items-center justify-center rounded-full p-1 transition-transform hover:scale-110 hover:bg-red-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 cursor-pointer'
                                  >
                                    <Balloon
                                      color={solved.balloonColor ?? undefined}
                                    />
                                  </button>
                                ) : (
                                  <Balloon
                                    color={solved.balloonColor ?? undefined}
                                  />
                                )}
                              </motion.div>
                          ) : (
                            <span>-</span>
                          )}
                        </AnimatePresence>
                      </TableCell>
                    );
                  })}
                </motion.tr>
              );
            })
          )}
        </TableBody>
      </Table>
        </MotionConfig>
      </Section>

      {role === 'ADMIN' && (
        <DialogUndoSolvedQuestion
          open={openUndo}
          setOpen={setOpenUndo}
          contestId={contestId}
          target={undoTarget}
          onUndone={applyLocalUnsolve}
        />
      )}
    </>
  );
}
