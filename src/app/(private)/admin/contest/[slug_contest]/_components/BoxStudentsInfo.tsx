'use client';

import BoxContainer from '@/components/BoxContainer';
import Balloon from '@/components/Balloon';
import DialogUndoSolvedQuestion, {
  type UndoSolvedQuestionTarget,
} from '@/components/DialogUndoSolvedQuestion';
import { Button } from '@/components/ui/button';
import {
  IconArrowBackUp,
  IconCircleMinus,
  IconEdit,
  IconUserFilled,
  IconUserPlus,
} from '@tabler/icons-react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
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
import {
  createStudentAction,
  deleteStudentAction,
  updateStudentAction,
} from '../action';
import {
  createStudentFormSchema,
  updateStudentFormSchema,
  type CreateStudentFormInput,
  type UpdateStudentFormInput,
} from '../schema';

const SOLVED_TIME_FORMATTER = new Intl.DateTimeFormat('pt-BR', {
  dateStyle: 'short',
  timeStyle: 'short',
  timeZone: 'America/Sao_Paulo',
});

function hasFieldValidationErrors(
  validationErrors: Record<string, unknown> | undefined
): boolean {
  if (!validationErrors) {
    return false;
  }

  return Object.entries(validationErrors).some(([key, value]) => {
    if (key === '_errors' || !value || typeof value !== 'object') {
      return false;
    }
    const errors = (value as { _errors?: unknown })._errors;
    return Array.isArray(errors) && errors.length > 0;
  });
}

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
        const validationErrors = error.validationErrors as
          | Record<string, unknown>
          | undefined;
        const rootError = applySafeActionValidationErrors(
          form,
          validationErrors
        );
        if (rootError) {
          setFormError(rootError);
        } else if (error.serverError) {
          setFormError(error.serverError);
        } else if (!hasFieldValidationErrors(validationErrors)) {
          setFormError('Erro ao cadastrar participante');
        }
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

function DialogEditStudent({
  open,
  setOpen,
  contestId,
  student,
  onRequestUndo,
}: {
  open: boolean;
  setOpen: (v: boolean) => void;
  contestId: string;
  student: StudentDTO | null;
  onRequestUndo: (target: UndoSolvedQuestionTarget) => void;
}) {
  const [formError, setFormError] = useState<string | null>(null);
  const lastInitializedKeyRef = useRef<string | null>(null);

  const form = useForm<UpdateStudentFormInput>({
    resolver: zodResolver(updateStudentFormSchema),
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
    updateStudentAction,
    {
      onSuccess: () => {
        setFormError(null);
        setOpen(false);
      },
      onError: ({ error }) => {
        const validationErrors = error.validationErrors as
          | Record<string, unknown>
          | undefined;
        const rootError = applySafeActionValidationErrors(
          form,
          validationErrors
        );
        if (rootError) {
          setFormError(rootError);
        } else if (error.serverError) {
          setFormError(error.serverError);
        } else if (!hasFieldValidationErrors(validationErrors)) {
          setFormError('Erro ao atualizar participante');
        }
      },
    }
  );

  useEffect(() => {
    if (!open || !student) {
      lastInitializedKeyRef.current = null;
      resetAction();
      const t = setTimeout(() => setFormError(null), 0);
      return () => clearTimeout(t);
    }

    const initKey = `${open}:${student.id}`;
    if (lastInitializedKeyRef.current !== initKey) {
      lastInitializedKeyRef.current = initKey;
      form.reset({
        name: student.name,
        email: student.email,
        password: '',
        schoolClass: student.schoolClass ?? '',
        age: student.age ?? undefined,
      });
      const t = setTimeout(() => setFormError(null), 0);
      return () => clearTimeout(t);
    }
  }, [open, student, form, resetAction]);

  function onSubmit(values: UpdateStudentFormInput) {
    if (!student) return;
    setFormError(null);
    execute({
      studentId: student.id,
      contestId,
      name: values.name,
      email: values.email,
      password: values.password,
      schoolClass: values.schoolClass,
      age: values.age,
    });
  }

  const isValid = form.formState.isValid;
  const solvedQuestions = student?.solvedQuestions ?? [];

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className='max-h-[90vh] overflow-y-auto'>
        <DialogHeader>
          <DialogTitle>Editar Participante</DialogTitle>
          <DialogDescription className='sr-only'>
            Formulário para editar dados e confirmações de questões do
            participante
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
                  <FormLabel>Nova Senha (opcional)</FormLabel>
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
                        max={120}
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
                className='cursor-pointer'
                onClick={() => setOpen(false)}
                disabled={isPending}
              >
                Cancelar
              </Button>
              <Button
                type='submit'
                className='cursor-pointer'
                disabled={!isValid || isPending || !student}
              >
                {isPending ? 'Salvando...' : 'Salvar'}
              </Button>
            </DialogFooter>
          </form>
        </Form>

        {student && (
          <div className='border-t pt-4 mt-2 space-y-3'>
            <h3 className='font-semibold text-sm text-foreground'>
              Questões confirmadas ({solvedQuestions.length})
            </h3>

            {solvedQuestions.length === 0 ? (
              <p className='text-sm text-muted-foreground'>
                Nenhuma questão confirmada por este participante.
              </p>
            ) : (
              <ul className='space-y-2 max-h-52 overflow-y-auto pr-1'>
                {solvedQuestions.map((item) => (
                  <li
                    key={item.solvedQuestionId}
                    className='flex items-center justify-between gap-3 rounded-md border p-2.5'
                  >
                    <div className='flex items-center gap-2.5 min-w-0'>
                      <Balloon
                        color={item.balloonColor}
                        className='w-6 h-6 shrink-0'
                      />
                      <div className='min-w-0'>
                        <div className='text-sm font-medium truncate'>
                          Questão {item.questionOrder} — {item.questionTitle}
                        </div>
                        <div className='flex flex-wrap items-center gap-2 text-xs text-muted-foreground'>
                          <span>
                            {SOLVED_TIME_FORMATTER.format(
                              new Date(item.solvedAt)
                            )}
                          </span>
                          <span
                            className={
                              item.balloonDelivered
                                ? 'inline-flex items-center rounded-full bg-green-100 px-2 py-0.5 font-medium text-green-700'
                                : 'inline-flex items-center rounded-full bg-amber-100 px-2 py-0.5 font-medium text-amber-800'
                            }
                          >
                            {item.balloonDelivered
                              ? 'Balão entregue'
                              : 'Balão pendente'}
                          </span>
                        </div>
                      </div>
                    </div>

                    <Button
                      type='button'
                      size='sm'
                      variant='outline'
                      className='shrink-0 text-red-600 border-red-200 hover:bg-red-50 hover:text-red-700 cursor-pointer'
                      onClick={() =>
                        onRequestUndo({
                          solvedQuestionId: item.solvedQuestionId,
                          studentName: student.name,
                          questionOrder: item.questionOrder,
                          questionTitle: item.questionTitle,
                          balloonColor: item.balloonColor,
                          balloonDelivered: item.balloonDelivered,
                        })
                      }
                    >
                      <IconArrowBackUp className='w-4 h-4' />
                      Desfazer
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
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
  const [openEdit, setOpenEdit] = useState(false);
  const [editStudentId, setEditStudentId] = useState<string | null>(null);
  const [openDelete, setOpenDelete] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [deleteName, setDeleteName] = useState<string>('');
  const [openUndo, setOpenUndo] = useState(false);
  const [undoTarget, setUndoTarget] =
    useState<UndoSolvedQuestionTarget | null>(null);

  const editingStudent =
    students.find((student) => student.id === editStudentId) ?? null;

  useLayoutEffect(() => {
    return () => {
      setOpenAdd(false);
      setOpenEdit(false);
      setOpenDelete(false);
      setOpenUndo(false);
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
              {students.map((student) => {
                const solvedCount = student.solvedQuestions.length;
                return (
                  <li
                    key={student.id}
                    className='w-full border rounded-md p-3 flex justify-between items-center'
                  >
                    <div className='min-w-0'>
                      <div className='font-medium'>{student.name}</div>
                      <div className='text-sm text-muted-foreground'>
                        {student.email}
                      </div>
                      <div className='text-sm text-muted-foreground'>
                        {student.schoolClass
                          ? `Turma: ${student.schoolClass}`
                          : 'Sem turma'}
                        {student.age ? ` • ${student.age} anos` : ''}
                        {solvedCount > 0
                          ? ` • ${solvedCount} ${solvedCount === 1 ? 'questão' : 'questões'}`
                          : ''}
                      </div>
                    </div>

                    <div className='flex items-center gap-1 shrink-0'>
                      <Button
                        variant='ghost'
                        title='Editar participante'
                        className='cursor-pointer'
                        onClick={() => {
                          setEditStudentId(student.id);
                          setOpenEdit(true);
                        }}
                      >
                        <IconEdit />
                      </Button>
                      <Button
                        variant='ghost'
                        title='Excluir estudante'
                        className='cursor-pointer'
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
                );
              })}
            </ul>
          )}
        </div>
      </div>

      <DialogAddStudent
        open={openAdd}
        setOpen={setOpenAdd}
        contestId={contestId}
      />
      <DialogEditStudent
        open={openEdit}
        setOpen={setOpenEdit}
        contestId={contestId}
        student={editingStudent}
        onRequestUndo={(target) => {
          setUndoTarget(target);
          setOpenUndo(true);
        }}
      />
      <DialogDeleteStudent
        open={openDelete}
        setOpen={setOpenDelete}
        studentId={deleteId}
        studentName={deleteName}
        contestId={contestId}
      />
      <DialogUndoSolvedQuestion
        open={openUndo}
        setOpen={setOpenUndo}
        contestId={contestId}
        target={undoTarget}
      />
    </BoxContainer>
  );
}
