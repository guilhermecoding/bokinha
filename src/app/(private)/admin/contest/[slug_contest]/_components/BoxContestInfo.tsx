'use client';

import BoxContainer from '@/components/BoxContainer';
import { Button } from '@/components/ui/button';
import {
  IconBalloonFilled,
  IconChecklist,
  IconEdit,
  IconExternalLink,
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
import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect, useLayoutEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAction } from 'next-safe-action/hooks';
import { applySafeActionValidationErrors } from '@/lib/form-errors';
import type { ContestDetailDTO } from '@/services/contest/contest.type';
import { updateContestAction } from '../action';
import {
  updateContestFormSchema,
  type UpdateContestFormInput,
} from '../schema';

function formatContestDate(iso: string) {
  return new Intl.DateTimeFormat('pt-BR', {
    dateStyle: 'short',
    timeStyle: 'short',
    timeZone: 'America/Sao_Paulo',
  }).format(new Date(iso));
}

function toLocalDatetimeLocal(iso?: string | null) {
  if (!iso) return '';
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  const year = d.getFullYear();
  const month = pad(d.getMonth() + 1);
  const day = pad(d.getDate());
  const hours = pad(d.getHours());
  const minutes = pad(d.getMinutes());
  return `${year}-${month}-${day}T${hours}:${minutes}`;
}

export default function BoxContestInfo({
  contest,
}: {
  contest: ContestDetailDTO;
}) {
  const router = useRouter();
  const [openEdit, setOpenEdit] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const form = useForm<UpdateContestFormInput>({
    resolver: zodResolver(updateContestFormSchema),
    mode: 'onChange',
    defaultValues: {
      name: contest.name,
      adminPassword: '',
      startTime: toLocalDatetimeLocal(contest.startTime),
      endTime: toLocalDatetimeLocal(contest.endTime),
    },
  });

  useLayoutEffect(() => {
    return () => {
      setOpenEdit(false);
    };
  }, []);

  useEffect(() => {
    if (openEdit) {
      form.reset({
        name: contest.name,
        adminPassword: '',
        startTime: toLocalDatetimeLocal(contest.startTime),
        endTime: toLocalDatetimeLocal(contest.endTime),
      });
    }
  }, [openEdit, contest, form]);

  const { execute, isPending, reset: resetAction } = useAction(
    updateContestAction,
    {
      onSuccess: ({ data }) => {
        setFormError(null);
        setOpenEdit(false);
        if (data?.slugChanged && data.contest.slug) {
          router.replace(`/admin/contest/${data.contest.slug}`);
        }
      },
      onError: ({ error }) => {
        const rootError = applySafeActionValidationErrors(
          form,
          error.validationErrors as Record<string, unknown> | undefined
        );
        setFormError(
          rootError ?? error.serverError ?? 'Erro ao atualizar competição'
        );
      },
    }
  );

  useEffect(() => {
    if (!openEdit) {
      resetAction();
      const t = setTimeout(() => setFormError(null), 0);
      return () => clearTimeout(t);
    }
  }, [openEdit, resetAction]);

  function onSubmit(values: UpdateContestFormInput) {
    setFormError(null);
    execute({
      contestId: contest.id,
      name: values.name,
      adminPassword: values.adminPassword,
      startTime: new Date(values.startTime).toISOString(),
      endTime: new Date(values.endTime).toISOString(),
    });
  }

  return (
    <BoxContainer className='w-full'>
      <div className='w-full flex flex-row items-center justify-between gap-2 mb-4'>
        <div className='w-auto flex flex-row justify-center sm:justify-start items-center gap-2'>
          <IconBalloonFilled className='w-6 h-6 sm:w-6 sm:h-6' />
          <h2 className='font-bold text-xl sm:text-2xl'>Detalhes</h2>
        </div>
        <Button variant='ghost' onClick={() => setOpenEdit(true)}>
          <IconEdit />
        </Button>
      </div>

      <div className='space-y-2'>
        <div>
          <strong>Nome:</strong> {contest.name}
        </div>
        <div>
          <strong>Slug:</strong> {contest.slug}
        </div>
        <div>
          <strong>Início:</strong> {formatContestDate(contest.startTime)}
        </div>
        <div>
          <strong>Fim:</strong> {formatContestDate(contest.endTime)}
        </div>
        <div>
          <strong>Criado em:</strong> {formatContestDate(contest.createdAt)}
        </div>
        <div>
          <strong>Última atualização:</strong>{' '}
          {formatContestDate(contest.updatedAt)}
        </div>
        <div className='flex flex-wrap items-center gap-4 pt-1'>
          <Link
            className='flex items-center gap-1 text-blue-500 hover:text-blue-700'
            href={`/admin/contest/${contest.slug}/score`}
            target='_blank'
            rel='noopener noreferrer'
          >
            <IconExternalLink className='w-5 h-5' /> Conferir Placar
          </Link>
          <Link
            className='flex items-center gap-1 text-blue-500 hover:text-blue-700'
            href={`/admin/contest/${contest.slug}/tasks`}
          >
            <IconChecklist className='w-5 h-5' /> Histórico de Tarefas
          </Link>
        </div>
      </div>

      <Dialog open={openEdit} onOpenChange={setOpenEdit}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Editar Competição</DialogTitle>
            <DialogDescription className='sr-only'>
              Formulário de edição
            </DialogDescription>
          </DialogHeader>

          <Form {...form}>
            <form
              onSubmit={form.handleSubmit(onSubmit)}
              autoComplete='off'
              className='space-y-4'
            >
              <FormField
                control={form.control}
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
                control={form.control}
                name='adminPassword'
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Nova Senha de Admin (opcional)</FormLabel>
                    <FormControl>
                      <input
                        {...field}
                        type='password'
                        autoComplete='new-password'
                        placeholder='Deixe em branco para manter a atual'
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
                  name='startTime'
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Início</FormLabel>
                      <FormControl>
                        <input
                          {...field}
                          type='datetime-local'
                          className='w-full rounded-md border px-3 py-2'
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name='endTime'
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Fim</FormLabel>
                      <FormControl>
                        <input
                          {...field}
                          type='datetime-local'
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
                  onClick={() => setOpenEdit(false)}
                  disabled={isPending}
                >
                  Cancelar
                </Button>
                <Button
                  type='submit'
                  disabled={!form.formState.isValid || isPending}
                >
                  {isPending ? 'Salvando...' : 'Salvar'}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>
    </BoxContainer>
  );
}
