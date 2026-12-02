'use client';

import { useMemo } from 'react';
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
import {
  useScoreboardStream,
  type ScoreboardConnectionStatus,
} from '@/hooks/use-scoreboard-stream';
import type { QuestionDTO } from '@/services/question/question.type';
import type {
  ScoreboardEntryDTO,
  ScoreboardSolvedItemDTO,
} from '@/services/scoreboard/scoreboard.type';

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
  initialQuestions,
  initialScoreboard,
  initialVersion,
}: {
  contestId: string;
  initialQuestions: QuestionDTO[];
  initialScoreboard: ScoreboardEntryDTO[];
  initialVersion: string;
}) {
  const {
    questions: questionsState,
    scoreboard,
    connectionStatus,
    lastUpdate,
  } = useScoreboardStream({
    contestId,
    initialQuestions,
    initialScoreboard,
    initialVersion,
  });

  const questions = useMemo(() => {
    return questionsState
      .slice()
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  }, [questionsState]);

  const badge = statusBadge(connectionStatus);

  return (
    <Table className='bg-white border border-gray-400 text-lg'>
      <TableCaption>
        <span className='inline-flex items-center gap-3'>
          <span className='inline-flex items-center gap-1.5 font-medium'>
            <span className={`inline-block h-2 w-2 rounded-full ${badge.dotClass}`} />
            {badge.label}
          </span>
          <span>• Última atualização: {lastUpdate ?? '—'}</span>
        </span>
      </TableCaption>

      <TableHeader>
        <TableRow className='bg-purple-900 hover:bg-purple-900! cursor-default'>
          <TableHead className='w-[52px] text-center text-white font-bold'>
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

      <TableBody>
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

            return (
              <TableRow key={entry.user.id}>
                <TableCell className='font-medium text-center'>
                  {idx + 1}
                </TableCell>
                <TableCell>{entry.user.name}</TableCell>

                {questions.map((q) => {
                  const solved = solvedMap.get(q.id);
                  return (
                    <TableCell key={q.id} className='text-center'>
                      {solved ? (
                        <div className='w-full flex justify-center'>
                          <Balloon color={solved.balloonColor ?? undefined} />
                        </div>
                      ) : (
                        '-'
                      )}
                    </TableCell>
                  );
                })}
              </TableRow>
            );
          })
        )}
      </TableBody>
    </Table>
  );
}
