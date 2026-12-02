'use client';

import { useEffect, useLayoutEffect, useState } from 'react';
import BoxContainer from '@/components/BoxContainer';
import { Button } from '@/components/ui/button';
import {
  IconCirclePlus,
  IconPlus,
  IconTrashFilled,
  IconVersionsFilled,
} from '@tabler/icons-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useAction } from 'next-safe-action/hooks';
import Balloon from '@/components/Balloon';
import { applySafeActionValidationErrors } from '@/lib/form-errors';
import type { QuestionDTO } from '@/services/question/question.type';
import { createQuestionAction, deleteQuestionAction } from '../action';
import {
  createQuestionFormSchema,
  type CreateQuestionFormInput,
} from '../schema';

function DialogAddQuestion({
  open,
  setOpen,
  contestId,
}: {
  open: boolean;
  setOpen: (v: boolean) => void;
  contestId: string;
}) {
  const [formError, setFormError] = useState<string | null>(null);

  const form = useForm<CreateQuestionFormInput>({
    resolver: zodResolver(createQuestionFormSchema),
    mode: 'onChange',
    defaultValues: {
      title: '',
      order: undefined,
      balloonColor: '#ffffff',
    },
  });

  const { execute, isPending, reset: resetAction } = useAction(
    createQuestionAction,
    {
      onSuccess: () => {
        form.reset();
        setFormError(null);
        setOpen(false);
      },
      onError: ({ error }) => {
        const rootError = applySafeActionValidationErrors(
          form,
          error.validationErrors as Record<string, unknown> | undefined
        );
        setFormError(rootError ?? error.serverError ?? 'Erro ao criar questão');
      },
    }
  );

  useEffect(() => {
    if (!open) {
      form.reset();
      resetAction();
      const t = setTimeout(() => setFormError(null), 0);
      return () => clearTimeout(t);
    }
  }, [open, form, resetAction]);

  function onSubmit(values: CreateQuestionFormInput) {
    setFormError(null);
    execute({
      title: values.title,
      order: values.order === undefined ? undefined : Number(values.order),
      balloonColor: values.balloonColor,
      contestId,
    });
  }

  const isValid = form.formState.isValid;

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Adicionar Questão</DialogTitle>
          <DialogDescription className='sr-only'>
            Formulário para criação de nova questão
          </DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className='space-y-4'>
            <FormField
              control={form.control}
              name='title'
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Título</FormLabel>
                  <FormControl>
                    <input
                      {...field}
                      required
                      className='w-full rounded-md border px-3 py-2'
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className='grid grid-cols-2 gap-4'>
              <FormField
                control={form.control}
                name='balloonColor'
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Cor do Balão (hex)</FormLabel>
                    <FormControl>
                      <input
                        {...field}
                        className='w-full rounded-md border px-3 py-2'
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            {formError && (
              <p className='text-sm text-destructive'>{formError}</p>
            )}

            <DialogFooter className='flex gap-2'>
              <Button
                type='button'
                variant='outline'
                onClick={() => setOpen(false)}
                disabled={isPending}
              >
                Cancelar
              </Button>
              <Button type='submit' disabled={!isValid || isPending}>
                {isPending ? (
                  'Criando...'
                ) : (
                  <>
                    <IconPlus className='mr-2' /> Criar
                  </>
                )}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}

function CardQuestion({ question }: { question: QuestionDTO }) {
  return (
    <div className='w-full flex flex-row gap-4 px-2'>
      <div className='flex items-center'>
        <span className='text-2xl font-bold text-muted-foreground'>
          {question.order ?? '—'}
        </span>
      </div>

      <div className='flex items-center'>
        <Balloon color={question.balloonColor} />
      </div>

      <div>
        <div className='font-medium'>{question.title}</div>
        <div className='text-sm text-muted-foreground'>
          Cor: {question.balloonColor?.toLocaleUpperCase() ?? '—'}
        </div>
      </div>
    </div>
  );
}

function CardDeleteQuestion({
  open,
  setOpen,
  questionId,
  questionTitle,
  contestId,
}: {
  open: boolean;
  setOpen: (v: boolean) => void;
  questionId: string | null;
  questionTitle?: string;
  contestId: string;
}) {
  const { execute, isPending, result, reset } = useAction(
    deleteQuestionAction,
    {
      onSuccess: () => {
        setOpen(false);
      },
    }
  );

  useEffect(() => {
    if (!open) {
      reset();
    }
  }, [open, reset]);

  function handleDelete() {
    if (!questionId) return;
    execute({ questionId, contestId });
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Excluir Questão</DialogTitle>
          <DialogDescription className='sr-only'>
            Confirma exclusão da questão
          </DialogDescription>
        </DialogHeader>

        <div className='py-4 space-y-2'>
          <p>
            Tem certeza que deseja excluir a questão{' '}
            <strong>{questionTitle}</strong>?
          </p>
          {result.serverError && (
            <p className='text-sm text-destructive'>{result.serverError}</p>
          )}
        </div>

        <DialogFooter>
          <Button
            variant='outline'
            onClick={() => setOpen(false)}
            disabled={isPending}
          >
            Cancelar
          </Button>
          <Button
            variant='destructive'
            onClick={handleDelete}
            disabled={isPending || !questionId}
          >
            {isPending ? 'Excluindo...' : 'Excluir'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default function BoxQuestions({
  contestId,
  questions,
}: {
  contestId: string;
  questions: QuestionDTO[];
}) {
  const [openAddQ, setOpenAddQ] = useState<boolean>(false);
  const [openDeleteQ, setOpenDeleteQ] = useState<boolean>(false);
  const [deleteQuestionId, setDeleteQuestionId] = useState<string | null>(null);
  const [deleteQuestionTitle, setDeleteQuestionTitle] = useState<string>('');

  useLayoutEffect(() => {
    return () => {
      setOpenAddQ(false);
      setOpenDeleteQ(false);
    };
  }, []);

  return (
    <BoxContainer>
      <div className='w-full flex flex-col sm:flex-row items-center justify-between gap-4 mb-4'>
        <div className='flex flex-row items-center gap-2'>
          <IconVersionsFilled className='w-5 h-5 sm:w-6 sm:h-6' />
          <h2 className='font-bold text-xl sm:text-2xl'>Questões</h2>
        </div>
        <div className='w-full sm:w-auto'>
          <Button
            variant='default'
            className='w-full sm:w-auto bg-green-600 text-base p-6 hover:bg-green-700 hover:cursor-pointer'
            onClick={() => setOpenAddQ(true)}
          >
            <IconCirclePlus className='mr-2 h-5 w-5' />
            Adicionar Questão
          </Button>
        </div>
      </div>

      <div className='w-full'>
        {questions.length === 0 ? (
          <p className='text-muted-foreground'>Nenhuma questão encontrada.</p>
        ) : (
          <ul className='w-full space-y-2'>
            {questions
              .slice()
              .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
              .map((q) => (
                <li
                  key={q.id}
                  className='w-full border rounded-md p-3 flex justify-between items-center'
                >
                  <CardQuestion question={q} />

                  <div className='flex items-center gap-2'>
                    <Button
                      variant='ghost'
                      title='Excluir questão'
                      onClick={() => {
                        setDeleteQuestionId(q.id);
                        setDeleteQuestionTitle(q.title);
                        setOpenDeleteQ(true);
                      }}
                    >
                      <IconTrashFilled color='red' />
                    </Button>
                  </div>
                </li>
              ))}
          </ul>
        )}
      </div>

      <DialogAddQuestion
        open={openAddQ}
        setOpen={setOpenAddQ}
        contestId={contestId}
      />
      <CardDeleteQuestion
        open={openDeleteQ}
        setOpen={setOpenDeleteQ}
        questionId={deleteQuestionId}
        questionTitle={deleteQuestionTitle}
        contestId={contestId}
      />
    </BoxContainer>
  );
}
