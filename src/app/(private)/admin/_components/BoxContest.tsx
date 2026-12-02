'use client';

import { Button } from '@/components/ui/button';
import {
  IconEyeFilled,
  IconHexagonPlusFilled,
  IconTrashFilled,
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
import { useEffect, useLayoutEffect, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { useRouter } from 'next/navigation';
import { useAction } from 'next-safe-action/hooks';
import { applySafeActionValidationErrors } from '@/lib/form-errors';
import type { ContestSummaryDTO } from '@/services/contest/contest.type';
import { createContestAction, deleteContestAction } from '../action';
import { createContestSchema, type CreateContestInput } from '../schema';

function formatContestDate(iso: string) {
  return new Intl.DateTimeFormat('pt-BR', {
    dateStyle: 'short',
    timeStyle: 'short',
    timeZone: 'America/Sao_Paulo',
  }).format(new Date(iso));
}

function CardCreateContest({
  open,
  setOpen,
}: {
  open: boolean;
  setOpen: (open: boolean) => void;
}) {
  const [formError, setFormError] = useState<string | null>(null);

  const formCreateContest = useForm<CreateContestInput>({
    resolver: zodResolver(createContestSchema),
    mode: 'onChange',
    defaultValues: {
      name: '',
      adminPassword: '',
      startTime: '',
      endTime: '',
    },
  });

  const { execute, isPending, reset: resetAction } = useAction(
    createContestAction,
    {
      onSuccess: () => {
        formCreateContest.reset();
        setFormError(null);
        setOpen(false);
      },
      onError: ({ error }) => {
        const rootError = applySafeActionValidationErrors(
          formCreateContest,
          error.validationErrors as Record<string, unknown> | undefined
        );
        setFormError(rootError ?? error.serverError ?? 'Erro ao criar competição');
      },
    }
  );

  useEffect(() => {
    if (!open) {
      formCreateContest.reset();
      resetAction();
      const t = setTimeout(() => setFormError(null), 0);
      return () => clearTimeout(t);
    }
  }, [open, formCreateContest, resetAction]);

  function onSubmitCreateContest(data: CreateContestInput) {
    setFormError(null);
    execute({
      ...data,
      startTime: new Date(data.startTime).toISOString(),
      endTime: new Date(data.endTime).toISOString(),
    });
  }

  const isValid = formCreateContest.formState.isValid;

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Criar Nova Competição</DialogTitle>
          <DialogDescription className='sr-only'>
            Card para criar novas competições
          </DialogDescription>
        </DialogHeader>

        <Form {...formCreateContest}>
          <form
            onSubmit={formCreateContest.handleSubmit(onSubmitCreateContest)}
            className='space-y-4'
          >
            <FormField
              control={formCreateContest.control}
              name='name'
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Nome</FormLabel>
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

            <FormField
              control={formCreateContest.control}
              name='adminPassword'
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Senha de Admin</FormLabel>
                  <FormControl>
                    <input
                      {...field}
                      type='password'
                      autoComplete='new-password'
                      className='w-full rounded-md border px-3 py-2'
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className='grid grid-cols-2 gap-4'>
              <FormField
                control={formCreateContest.control}
                name='startTime'
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Início</FormLabel>
                    <FormControl>
                      <input
                        {...field}
                        type='datetime-local'
                        required
                        aria-invalid={
                          !!formCreateContest.formState.errors.startTime
                        }
                        className='w-full rounded-md border px-3 py-2'
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={formCreateContest.control}
                name='endTime'
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Fim</FormLabel>
                    <FormControl>
                      <input
                        {...field}
                        type='datetime-local'
                        required
                        aria-invalid={
                          !!formCreateContest.formState.errors.endTime
                        }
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

            <DialogFooter>
              <Button
                type='button'
                variant='outline'
                onClick={() => setOpen(false)}
                disabled={isPending}
              >
                Cancelar
              </Button>

              <Button
                type='submit'
                variant='default'
                disabled={!isValid || isPending}
                aria-disabled={!isValid || isPending}
                className='bg-purple-800 hover:bg-purple-900 hover:cursor-pointer'
              >
                {isPending ? 'Criando...' : 'Criar'}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}

function CardDeleteContest({
  openCardDelete,
  setOpenCardDelete,
  contestId,
  contestName,
}: {
  openCardDelete: boolean;
  setOpenCardDelete: (openCardDelete: boolean) => void;
  contestId: string | null;
  contestName?: string;
}) {
  const { execute, isPending, result, reset } = useAction(deleteContestAction, {
    onSuccess: () => {
      setOpenCardDelete(false);
    },
  });

  useEffect(() => {
    if (!openCardDelete) {
      reset();
    }
  }, [openCardDelete, reset]);

  function handleDelete() {
    if (!contestId) return;
    execute({ id: contestId });
  }

  return (
    <Dialog open={openCardDelete} onOpenChange={setOpenCardDelete}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Excluir Competição</DialogTitle>
          <DialogDescription className='sr-only'>
            Confirmação de exclusão da competição
          </DialogDescription>
        </DialogHeader>

        <div className='py-4 space-y-2'>
          <p>
            Tem certeza que deseja excluir a competição{' '}
            <strong>{contestName}</strong>?
          </p>
          {result.serverError && (
            <p className='text-sm text-destructive'>{result.serverError}</p>
          )}
        </div>

        <DialogFooter>
          <Button
            variant='outline'
            onClick={() => setOpenCardDelete(false)}
            disabled={isPending}
          >
            Cancelar
          </Button>

          <Button
            variant='destructive'
            onClick={handleDelete}
            disabled={isPending || !contestId}
            aria-disabled={isPending || !contestId}
          >
            {isPending ? 'Excluindo...' : 'Excluir'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Exibe a lista de competições e permite criar novas competições.
 */
export default function BoxContest({
  contests,
}: {
  contests: ContestSummaryDTO[];
}) {
  const [open, setOpen] = useState<boolean>(false);
  const [openDelete, setOpenDelete] = useState<boolean>(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [deleteName, setDeleteName] = useState<string>('');

  const router = useRouter();

  useLayoutEffect(() => {
    return () => {
      setOpen(false);
      setOpenDelete(false);
    };
  }, []);

  return (
    <>
      <div className='bg-white p-6 border border-muted-foreground rounded-md'>
        {/* Header Section */}
        <div className='flex flex-row justify-between items-center'>
          <h2 className='font-bold text-2xl sm:text-3xl'>Competições</h2>
          <Button
            variant='default'
            className='bg-purple-800 text-base p-6 hover:bg-purple-900 hover:cursor-pointer'
            onClick={() => setOpen(true)}
          >
            <IconHexagonPlusFilled className='mr-2 h-5 w-5' />
            Criar
          </Button>
        </div>

        {/* Content Section */}
        <div className='flex flex-col items-center mt-10'>
          {contests.length === 0 ? (
            <p className='text-muted-foreground mt-4'>
              Nenhuma competição criada ainda.
            </p>
          ) : (
            <ul className='w-full space-y-2'>
              {contests.map((contest) => (
                <li key={contest.id} className='w-full border rounded-md p-4'>
                  <div className='flex justify-between items-center'>
                    <div>
                      <div className='font-medium'>{contest.name}</div>
                      <div className='text-sm text-muted-foreground'>
                        Início: {formatContestDate(contest.startTime)} | Término:{' '}
                        {formatContestDate(contest.endTime)}
                      </div>
                    </div>

                    <div className='flex items-center gap-2'>
                      <Button
                        variant='ghost'
                        title='Visualizar'
                        onClick={() =>
                          router.push(`/admin/contest/${contest.slug}`)
                        }
                      >
                        <IconEyeFilled />
                      </Button>

                      <Button
                        variant='ghost'
                        title='Excluir'
                        onClick={() => {
                          setDeleteId(contest.id);
                          setDeleteName(contest.name);
                          setOpenDelete(true);
                        }}
                      >
                        <IconTrashFilled color='red' />
                      </Button>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <CardCreateContest open={open} setOpen={setOpen} />
      <CardDeleteContest
        openCardDelete={openDelete}
        setOpenCardDelete={setOpenDelete}
        contestId={deleteId}
        contestName={deleteName}
      />
    </>
  );
}
