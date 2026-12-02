'use client';

import { useEffect } from 'react';
import { useAction } from 'next-safe-action/hooks';
import { IconAlertTriangle } from '@tabler/icons-react';
import Balloon from '@/components/Balloon';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Spinner } from '@/components/ui/spinner';
import { unsolveQuestionAction } from '@/app/(private)/admin/contest/[slug_contest]/action';

export type UndoSolvedQuestionTarget = {
  solvedQuestionId: string;
  studentName: string;
  questionOrder: number | null;
  questionTitle: string | null;
  balloonColor: string | null;
  balloonDelivered: boolean;
};

export default function DialogUndoSolvedQuestion({
  open,
  setOpen,
  contestId,
  target,
  onUndone,
}: {
  open: boolean;
  setOpen: (v: boolean) => void;
  contestId: string;
  target: UndoSolvedQuestionTarget | null;
  onUndone?: (solvedQuestionId: string) => void;
}) {
  const { execute, isPending, result, reset } = useAction(
    unsolveQuestionAction,
    {
      onSuccess: ({ data }) => {
        setOpen(false);
        if (data?.solvedQuestionId) {
          onUndone?.(data.solvedQuestionId);
        }
      },
    }
  );

  useEffect(() => {
    if (!open) {
      reset();
    }
  }, [open, reset]);

  function handleConfirmUndo() {
    if (!target) return;
    execute({
      solvedQuestionId: target.solvedQuestionId,
      contestId,
    });
  }

  const validationMessage = result.validationErrors?._errors?.[0];
  const displayError = validationMessage ?? result.serverError ?? null;

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Desfazer Confirmação de Questão</DialogTitle>
          <DialogDescription>
            Esta ação remove a confirmação da questão e recalcula o placar da
            competição.
          </DialogDescription>
        </DialogHeader>

        {target && (
          <div className='py-2 space-y-3'>
            <div className='flex items-center gap-3 rounded-lg border p-3 bg-muted/30'>
              <Balloon
                color={target.balloonColor}
                className='w-7 h-7 shrink-0'
              />
              <div className='min-w-0'>
                <div className='font-medium truncate'>
                  Questão {target.questionOrder ?? '—'} —{' '}
                  {target.questionTitle ?? 'Questão'}
                </div>
                <div className='text-sm text-muted-foreground truncate'>
                  Participante: <strong>{target.studentName}</strong>
                </div>
              </div>
            </div>

            {target.balloonDelivered && (
              <div className='flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900'>
                <IconAlertTriangle className='w-5 h-5 shrink-0 text-amber-600 mt-0.5' />
                <p>
                  <strong>Atenção:</strong> o balão desta questão já foi marcado
                  como entregue. Ao desfazer, a tarefa de entrega vinculada
                  também será removida do histórico.
                </p>
              </div>
            )}

            {displayError && (
              <p className='text-sm text-destructive'>{displayError}</p>
            )}
          </div>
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
            type='button'
            variant='destructive'
            className='cursor-pointer hover:bg-red-700'
            onClick={handleConfirmUndo}
            disabled={isPending || !target}
          >
            {isPending ? (
              <>
                <Spinner />
                <span>Desfazendo...</span>
              </>
            ) : (
              'Desfazer confirmação'
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
