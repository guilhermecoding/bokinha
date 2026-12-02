'use client';

import BoxContainer from '@/components/BoxContainer';
import { Button } from '@/components/ui/button';
import {
  IconCircleMinus,
  IconUserFilled,
  IconUserPlus,
} from '@tabler/icons-react';
import { useEffect, useLayoutEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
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
import { useAction } from 'next-safe-action/hooks';
import { applySafeActionValidationErrors } from '@/lib/form-errors';
import type { StudentDTO } from '@/services/user/user.type';
import { createStudentAction, deleteStudentAction } from '../action';
import {
  createStudentFormSchema,
  type CreateStudentFormInput,
} from '../schema';

function DialogAddStudent({
  open,
  setOpen,
  contestId,
}: {
  open: boolean;
  setOpen: (v: boolean) => void;
  contestId: string;
}) {
  const [formError, setFormError] = useState<string | null>(null);

  const form = useForm<CreateStudentFormInput>({
    resolver: zodResolver(createStudentFormSchema),
    mode: 'onChange',
    defaultValues: {
      name: '',
      email: '',
      password: '',
      schoolClass: '',
      age: undefined,
    },
  });

  const { execute, isPending, reset: resetAction } = useAction(
    createStudentAction,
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
        setFormError(
          rootError ?? error.serverError ?? 'Erro ao cadastrar participante'
        );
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

  function onSubmit(values: CreateStudentFormInput) {
    setFormError(null);
    execute({
      ...values,
      contestId,
    });
  }

  const isValid = form.formState.isValid;

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Adicionar Participante</DialogTitle>
          <DialogDescription className='sr-only'>
            Formulário para cadastrar novos participantes
          </DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className='space-y-4'>
            <FormField
              control={form.control}
              name='name'
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Nome</FormLabel>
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

            <FormField
              control={form.control}
              name='email'
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Email</FormLabel>
                  <FormControl>
                    <input
                      {...field}
                      type='email'
                      required
                      className='w-full rounded-md border px-3 py-2'
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name='password'
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Senha</FormLabel>
                  <FormControl>
                    <input
                      {...field}
                      type='password'
                      autoComplete='new-password'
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
                name='schoolClass'
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Turma</FormLabel>
                    <FormControl>
                      <input
                        {...field}
                        value={field.value ?? ''}
                        className='w-full rounded-md border px-3 py-2'
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name='age'
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Idade</FormLabel>
                    <FormControl>
                      <input
                        type='number'
                        min={1}
                        step={1}
                        value={field.value ?? ''}
                        onChange={(e) => {
                          const v = e.target.value;
                          field.onChange(v === '' ? undefined : Number(v));
                        }}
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
                {isPending ? 'Adicionando...' : 'Adicionar'}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}

function DialogDeleteStudent({
  open,
  setOpen,
  studentId,
  studentName,
  contestId,
}: {
  open: boolean;
  setOpen: (v: boolean) => void;
  studentId: string | null;
  studentName?: string;
  contestId: string;
}) {
  const { execute, isPending, result, reset } = useAction(deleteStudentAction, {
    onSuccess: () => {
      setOpen(false);
    },
  });

  useEffect(() => {
    if (!open) {
      reset();
    }
  }, [open, reset]);

  function handleDelete() {
    if (!studentId) return;
    execute({ studentId, contestId });
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Excluir Estudante</DialogTitle>
          <DialogDescription className='sr-only'>
            Confirmação de exclusão do estudante
          </DialogDescription>
        </DialogHeader>

        <div className='py-4 space-y-2'>
          <p>
            Tem certeza que deseja excluir o estudante{' '}
            <strong>{studentName}</strong>?
          </p>
          {result.serverError && (
            <p className='text-sm text-destructive'>{result.serverError}</p>
          )}
        </div>

        <DialogFooter className='flex gap-2'>
          <Button
            className='cursor-pointer'
            variant='outline'
            onClick={() => setOpen(false)}
            disabled={isPending}
          >
            Cancelar
          </Button>
          <Button
            variant='destructive'
            className='cursor-pointer hover:bg-red-700'
            onClick={handleDelete}
            disabled={isPending || !studentId}
          >
            {isPending ? 'Excluindo...' : 'Excluir'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default function BoxStudentsInfo({
  contestId,
  students,
}: {
  contestId: string;
  students: StudentDTO[];
}) {
  const [openAdd, setOpenAdd] = useState(false);
  const [openDelete, setOpenDelete] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [deleteName, setDeleteName] = useState<string>('');

  useLayoutEffect(() => {
    return () => {
      setOpenAdd(false);
      setOpenDelete(false);
    };
  }, []);

  return (
    <BoxContainer className='w-full flex flex-col'>
      {/* Cabeçalho */}
      <div className='w-full flex flex-col sm:flex-row items-center justify-between gap-4'>
        <div className='flex flex-row items-center gap-2'>
          <IconUserFilled className='w-5 h-5 sm:w-6 sm:h-6' />
          <h2 className='font-bold text-xl sm:text-2xl'>Participantes</h2>
        </div>
        <Button
          variant='default'
          className='w-full sm:w-auto bg-purple-800 text-base p-6 hover:bg-purple-900 hover:cursor-pointer'
          onClick={() => setOpenAdd(true)}
        >
          <IconUserPlus className='mr-2 h-5 w-5' />
          Adicionar
        </Button>
      </div>

      {/* Conteúdo: área scrollable */}
      <div className='mt-6 w-full flex-1'>
        <div className='w-full h-full max-h-[40vh] overflow-auto'>
          {students.length === 0 ? (
            <p className='text-muted-foreground'>Nenhum aluno encontrado.</p>
          ) : (
            <ul className='w-full space-y-2'>
              {students.map((student) => (
                <li
                  key={student.id}
                  className='w-full border rounded-md p-3 flex justify-between items-center'
                >
                  <div>
                    <div className='font-medium'>{student.name}</div>
                    <div className='text-sm text-muted-foreground'>
                      {student.email}
                    </div>
                    <div className='text-sm text-muted-foreground'>
                      {student.schoolClass
                        ? `Turma: ${student.schoolClass}`
                        : 'Sem turma'}
                      {student.age ? ` • ${student.age} anos` : ''}
                    </div>
                  </div>

                  <div className='flex items-center gap-2'>
                    <Button
                      variant='ghost'
                      title='Excluir estudante'
                      onClick={() => {
                        setDeleteId(student.id);
                        setDeleteName(student.name);
                        setOpenDelete(true);
                      }}
                    >
                      <IconCircleMinus className='text-red-500' />
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <DialogAddStudent
        open={openAdd}
        setOpen={setOpenAdd}
        contestId={contestId}
      />
      <DialogDeleteStudent
        open={openDelete}
        setOpen={setOpenDelete}
        studentId={deleteId}
        studentName={deleteName}
        contestId={contestId}
      />
    </BoxContainer>
  );
}
