'use client';

import { useEffect, useState } from 'react';
import BoxContainer from '@/components/BoxContainer';
import { useAction } from 'next-safe-action/hooks';
import type { TeamQuestionDTO } from '@/services/question/question.type';
import { getTeamQuestionsAction } from '../action';
import CardQuestion from './CardQuestion';

export default function ContainerQuestions({
  contestId,
  initialQuestions,
}: {
  contestId: string;
  initialQuestions: TeamQuestionDTO[];
}) {
  const [questions, setQuestions] =
    useState<TeamQuestionDTO[]>(initialQuestions);

  useEffect(() => {
    setQuestions(initialQuestions);
  }, [initialQuestions]);

  const { execute } = useAction(getTeamQuestionsAction, {
    onSuccess: ({ data }) => {
      if (data?.questions) {
        setQuestions(data.questions);
      }
    },
  });

  useEffect(() => {
    const interval = setInterval(() => {
      if (!document.hidden) {
        execute({ contestId });
      }
    }, 10000);

    return () => clearInterval(interval);
  }, [contestId, execute]);

  function handleSolved(questionId: string) {
    setQuestions((current) =>
      current.map((item) =>
        item.id === questionId ? { ...item, done: true } : item
      )
    );
  }

  return (
    <BoxContainer className='w-full h-full rounded-3xl space-y-3'>
      <div className='w-full flex justify-center'>
        <h1 className='text-muted-foreground text-lg'>Questões</h1>
      </div>

      {questions.length === 0 ? (
        <div className='p-4 text-muted-foreground'>
          Nenhuma questão encontrada.
        </div>
      ) : (
        <div className='grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3'>
          {questions.map((q) => (
            <div key={q.id}>
              <CardQuestion question={q} onSolved={handleSolved} />
            </div>
          ))}
        </div>
      )}
    </BoxContainer>
  );
}
