'use client';

import { useLayoutEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import Balloon from '@/components/Balloon';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useAction } from 'next-safe-action/hooks';
import conffets from '@/components/conffets';
import { Spinner } from '@/components/ui/spinner';
import type { TeamQuestionDTO } from '@/services/question/question.type';
import { solveQuestionAction } from '../action';

export default function CardQuestion({
  question,
  onSolved,
}: {
  question: TeamQuestionDTO;
  onSolved?: (questionId: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);

  useLayoutEffect(() => {
    return () => {
      setOpen(false);
    };
  }, []);

  const { execute, isPending, result, reset } = useAction(solveQuestionAction, {
    onSuccess: () => {
      setOpen(false);
      setPassword('');
      setLocalError(null);
      conffets();
      onSolved?.(question.id);
    },
    onError: ({ error }) => {
      const validationMessage =
        error.validationErrors?.adminPassword?._errors?.[0] ??
        error.validationErrors?._errors?.[0];
      setLocalError(
        validationMessage ?? error.serverError ?? 'Erro ao confirmar questão'
      );
    },
  });

  function handleConfirm() {
    setLocalError(null);
    if (!password.trim()) {
      setLocalError('Informe a senha');
      return;
    }

    execute({
      questionId: question.id,
      adminPassword: password,
    });
  }

  const displayError =
    localError ??
    result.validationErrors?.adminPassword?._errors?.[0] ??
    result.serverError ??
    null;

  return (
    <div className='border border-gray-300 px-8 py-4 rounded-3xl flex flex-col gap-6'>
      <div className='flex flex-col gap-1'>
        <h2 className='text-muted-foreground'>Questão {question.order}</h2>
        <h2 className='text-xl font-bold flex items-center gap-2'>
          <Balloon color={question.balloonColor} /> {question.title}
        </h2>
      </div>

      <div className='flex w-full items-center justify-center'>
        {question.done ? (
          <div className='text-sm text-green-600 font-semibold'>Feito</div>
        ) : (
          <Button
            className='w-full bg-purple-800 hover:bg-purple-900 cursor-pointer'
            onClick={() => {
              reset();
              setLocalError(null);
              setPassword('');
              setOpen(true);
            }}
          >
            Terminei
          </Button>
        )}
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Senha de Admin</DialogTitle>
            <DialogDescription>
              Informe a senha de administrador da competição para confirmar a
              ação.
            </DialogDescription>
          </DialogHeader>

          <div className='pt-2'>
            <label className='block text-sm font-medium text-muted-foreground mb-2'>
              Senha
            </label>
            <input
              type='password'
              autoComplete='new-password'
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  if (!isPending && password.trim()) {
                    handleConfirm();
                  }
                }
              }}
              className='w-full rounded-md border px-3 py-2'
              placeholder='Senha de admin'
              autoFocus
            />
            {displayError && (
              <div className='text-sm text-destructive mt-2'>
                {displayError}
              </div>
            )}
          </div>

          <DialogFooter>
            <Button
              variant='outline'
              className='cursor-pointer'
              onClick={() => setOpen(false)}
              disabled={isPending}
            >
              Cancelar
            </Button>
            <Button
              className='bg-green-500 hover:bg-green-600 cursor-pointer'
              onClick={handleConfirm}
              disabled={isPending || !password.trim()}
            >
              {isPending ? (
                <>
                  <Spinner />
                  <span>Confirmando...</span>
                </>
              ) : (
                <span>Confirmar</span>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
