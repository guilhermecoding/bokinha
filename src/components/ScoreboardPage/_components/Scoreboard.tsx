'use client';

import { useEffect, useMemo, useState } from 'react';
import { useAction } from 'next-safe-action/hooks';
import type { SafeActionFn } from 'next-safe-action';
import type z from 'zod';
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
import type { QuestionDTO } from '@/services/question/question.type';
import type {
  ScoreboardEntryDTO,
  ScoreboardSolvedItemDTO,
} from '@/services/scoreboard/scoreboard.type';

type ScoreboardInputSchema = z.ZodObject<{
  contestId: z.ZodString;
}>;

type ScoreboardPayload = {
  questions: QuestionDTO[];
  scoreboard: ScoreboardEntryDTO[];
};

export type RefreshScoreboardAction = SafeActionFn<
  string,
  ScoreboardInputSchema,
  readonly [],
  unknown,
  ScoreboardPayload
>;

export default function Scoreboard({
  contestId,
  initialQuestions,
  initialScoreboard,
  refreshAction,
}: {
  contestId: string;
  initialQuestions: QuestionDTO[];
  initialScoreboard: ScoreboardEntryDTO[];
  refreshAction: RefreshScoreboardAction;
}) {
  const [questionsState, setQuestionsState] =
    useState<QuestionDTO[]>(initialQuestions);
  const [scoreboard, setScoreboard] =
    useState<ScoreboardEntryDTO[]>(initialScoreboard);
  const [lastUpdate, setLastUpdate] = useState<string | null>(null);

  useEffect(() => {
    setQuestionsState(initialQuestions);
  }, [initialQuestions]);

  useEffect(() => {
    setScoreboard(initialScoreboard);
  }, [initialScoreboard]);

  useEffect(() => {
    const t = setTimeout(() => {
      setLastUpdate(new Date().toLocaleTimeString('pt-BR'));
    }, 0);
    return () => clearTimeout(t);
  }, []);

  const { execute, isExecuting } = useAction(refreshAction, {
    onSuccess: ({ data }) => {
      if (data) {
        setQuestionsState(data.questions);
        setScoreboard(data.scoreboard);
      }
      setLastUpdate(new Date().toLocaleTimeString('pt-BR'));
    },
  });

  useEffect(() => {
    const interval = setInterval(() => {
      execute({ contestId });
    }, 10000);

    return () => clearInterval(interval);
  }, [contestId, execute]);

  const questions = useMemo(() => {
    return questionsState
      .slice()
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  }, [questionsState]);

  return (
    <Table className='bg-white border border-gray-400 text-lg'>
      <TableCaption>
        Última atualização: {lastUpdate ?? '—'}{' '}
        {isExecuting ? '(atualizando...)' : ''}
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
