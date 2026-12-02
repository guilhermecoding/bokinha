'use client';

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  Form,
  FormField,
  FormItem,
  FormLabel,
  FormControl,
  FormMessage,
} from '@/components/ui/form';
import { Button } from '@/components/ui/button';
import { signIn } from 'next-auth/react';
import { useRouter } from 'next/navigation';
import { useAction } from 'next-safe-action/hooks';
import { Spinner } from '@/components/ui/spinner';
import {
  IconArrowLeft,
  IconChevronRight,
  IconLogin2,
  IconShield,
  IconTrophy,
} from '@tabler/icons-react';
import type { ContestStatus } from '@/lib/get-content-status';
import type { LoginAccountOptionDTO } from '@/services/user/user.type';
import { Role } from '../../../../../generated/prisma/enums';
import { resolveLoginAccountsAction } from '../action';
import { loginSchema, type LoginInput } from '../schema';

const CONTEST_DATE_FORMATTER = new Intl.DateTimeFormat('pt-BR', {
  dateStyle: 'short',
  timeStyle: 'short',
  timeZone: 'America/Sao_Paulo',
});

function formatContestPeriod(
  startIso: string | null,
  endIso: string | null
): string | null {
  if (!startIso) {
    return null;
  }

  const startFormatted = CONTEST_DATE_FORMATTER.format(new Date(startIso));
  if (!endIso) {
    return startFormatted;
  }

  return `${startFormatted} – ${CONTEST_DATE_FORMATTER.format(new Date(endIso))}`;
}

function statusBadge(status: ContestStatus | null) {
  switch (status) {
    case 'RUNNING':
      return {
        label: 'Em andamento',
        className: 'bg-emerald-100 text-emerald-700',
      };
    case 'BEFORE':
      return {
        label: 'Em breve',
        className: 'bg-amber-100 text-amber-700',
      };
    case 'FINISHED':
      return {
        label: 'Encerrada',
        className: 'bg-gray-100 text-gray-600',
      };
    default:
      return null;
  }
}

export default function LoginForm() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [accountOptions, setAccountOptions] = useState<
    LoginAccountOptionDTO[] | null
  >(null);
  const [pendingCredentials, setPendingCredentials] =
    useState<LoginInput | null>(null);
  const [selectingUserId, setSelectingUserId] = useState<string | null>(null);
  const [selectionError, setSelectionError] = useState<string | null>(null);

  const { executeAsync } = useAction(resolveLoginAccountsAction);

  const form = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    mode: 'onChange',
    defaultValues: {
      email: '',
      password: '',
    },
  });

  function setInvalidCredentialsError() {
    form.setError('email', {
      message: 'Email ou senha inválidos',
    });
    form.setError('password', {
      message: 'Verifique suas credenciais',
    });
  }

  async function completeSignIn(
    email: string,
    password: string,
    userId: string
  ): Promise<boolean> {
    const result = await signIn('credentials', {
      email,
      password,
      userId,
      redirect: false,
    });

    if (result?.error) {
      return false;
    }

    // ✅ Busca a sessão atualizada para obter o role
    const response = await fetch('/api/auth/session');
    const session = await response.json();

    // ✅ Redireciona baseado no role
    if (session?.user?.role === Role.ADMIN) {
      router.push('/admin');
    } else if (session?.user?.contestSlug) {
      router.push(`/team/${session.user.contestSlug}`);
    } else {
      router.push('/');
    }

    // ✅ Force refresh para garantir que o middleware pegue o token
    router.refresh();
    return true;
  }

  // ---------------------
  // SUBMIT DO LOGIN
  // ---------------------
  async function onSubmit(values: LoginInput) {
    setLoading(true);
    try {
      const res = await executeAsync(values);

      if (!res?.data || res.serverError || res.validationErrors) {
        setInvalidCredentialsError();
        return;
      }

      if (res.data.status === 'authenticated') {
        const signedIn = await completeSignIn(
          values.email,
          values.password,
          res.data.option.userId
        );
        if (!signedIn) {
          setInvalidCredentialsError();
        }
        return;
      }

      setPendingCredentials(values);
      setAccountOptions(res.data.options);
      setSelectionError(null);
    } finally {
      setLoading(false);
    }
  }

  async function handleSelectOption(option: LoginAccountOptionDTO) {
    if (!pendingCredentials || selectingUserId !== null) {
      return;
    }

    setSelectionError(null);
    setSelectingUserId(option.userId);
    try {
      const signedIn = await completeSignIn(
        pendingCredentials.email,
        pendingCredentials.password,
        option.userId
      );

      if (!signedIn) {
        setSelectionError(
          'Não foi possível entrar nesta competição. Tente novamente.'
        );
      }
    } finally {
      setSelectingUserId(null);
    }
  }

  function handleBackToForm() {
    if (selectingUserId !== null) {
      return;
    }
    setAccountOptions(null);
    setPendingCredentials(null);
    setSelectionError(null);
    setSelectingUserId(null);
  }

  if (accountOptions) {
    return (
      <div className='space-y-4 p-6 rounded-2xl'>
        <div className='space-y-1'>
          <h3 className='text-lg font-semibold'>Escolha a competição</h3>
          <p className='text-sm text-muted-foreground'>
            Este email está cadastrado em mais de uma competição. Selecione em
            qual deseja entrar.
          </p>
        </div>

        <div className='max-h-72 overflow-y-auto space-y-2 pr-1'>
          {accountOptions.map((option) => {
            const isAdmin = option.role === Role.ADMIN;
            const badge = isAdmin ? null : statusBadge(option.contestStatus);
            const period = isAdmin
              ? null
              : formatContestPeriod(
                  option.contestStartTime,
                  option.contestEndTime
                );
            const isSelecting = selectingUserId === option.userId;

            return (
              <button
                key={option.userId}
                type='button'
                disabled={selectingUserId !== null}
                onClick={() => handleSelectOption(option)}
                className='w-full text-left rounded-xl bg-card border-2 border-gray-300 px-4 py-3 flex items-center justify-between gap-3 transition-colors hover:border-purple-700 hover:bg-purple-50/40 disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer'
              >
                <div className='flex items-start gap-3 min-w-0'>
                  <div className='mt-0.5 shrink-0 text-purple-700'>
                    {isAdmin ? (
                      <IconShield className='w-5 h-5' />
                    ) : (
                      <IconTrophy className='w-5 h-5' />
                    )}
                  </div>
                  <div className='min-w-0 space-y-1'>
                    <div className='flex flex-wrap items-center gap-2'>
                      <span className='font-medium truncate'>
                        {isAdmin
                          ? 'Painel Administrativo'
                          : (option.contestName ?? 'Competição')}
                      </span>
                      {isAdmin ? (
                        <span className='inline-flex items-center rounded-full bg-purple-100 px-2 py-0.5 text-xs font-semibold text-purple-700'>
                          Admin
                        </span>
                      ) : (
                        badge && (
                          <span
                            className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold ${badge.className}`}
                          >
                            {badge.label}
                          </span>
                        )
                      )}
                    </div>
                    {period && (
                      <p className='text-xs text-muted-foreground'>{period}</p>
                    )}
                  </div>
                </div>

                <div className='shrink-0 text-muted-foreground'>
                  {isSelecting ? (
                    <Spinner />
                  ) : (
                    <IconChevronRight className='w-5 h-5' />
                  )}
                </div>
              </button>
            );
          })}
        </div>

        {selectionError && (
          <p className='text-sm text-destructive'>{selectionError}</p>
        )}

        <Button
          type='button'
          variant='outline'
          disabled={selectingUserId !== null}
          onClick={handleBackToForm}
          className='w-full py-5 rounded-full cursor-pointer'
        >
          <IconArrowLeft className='w-4 h-4' />
          Voltar
        </Button>
      </div>
    );
  }

  return (
    <Form {...form}>
      <form
        onSubmit={form.handleSubmit(onSubmit)}
        className='space-y-4 p-6 rounded-2xl'
      >
        {/* EMAIL */}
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
                  placeholder='seu@email.com'
                  className='w-full rounded-xl bg-card border-2 border-gray-300 px-3 py-3'
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        {/* SENHA */}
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
                  placeholder='••••••'
                  className='w-full rounded-xl bg-card border-2 border-gray-300 px-3 py-3'
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        {/* BOTÃO */}
        <div className='flex mt-10 justify-end'>
          <Button
            type='submit'
            className='w-full py-6 rounded-full text-base bg-purple-700 hover:bg-purple-800 cursor-pointer'
            disabled={!form.formState.isValid || loading}
            aria-busy={loading}
          >
            {loading ? (
              <span className='inline-flex gap-2 items-center'>
                <Spinner />
                Entrando...
              </span>
            ) : (
              <span className='inline-flex gap-2 items-center'>
                <IconLogin2 />
                Entrar
              </span>
            )}
          </Button>
        </div>
      </form>
    </Form>
  );
}
