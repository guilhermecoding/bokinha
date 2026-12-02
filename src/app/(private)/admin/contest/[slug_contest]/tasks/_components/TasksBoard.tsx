'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  IconArrowBackUp,
  IconArrowBadgeLeftFilled,
  IconCheck,
  IconChecklist,
} from '@tabler/icons-react';
import { MotionConfig, motion } from 'motion/react';
import { useAction } from 'next-safe-action/hooks';
import Balloon from '@/components/Balloon';
import BoxContainer from '@/components/BoxContainer';
import Section from '@/components/Section';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import type { ScoreboardConnectionStatus } from '@/hooks/use-scoreboard-stream';
import { useTasksStream } from '@/hooks/use-tasks-stream';
import { cn } from '@/lib/utils';
import type { ContestScheduleSnapshotDTO } from '@/services/contest/contest.type';
import type { BalloonTaskDTO } from '@/services/task/task.type';
import { toggleBalloonTaskAction } from '../action';

type TaskFilter = 'all' | 'pending' | 'delivered';

const ROW_LAYOUT_TRANSITION = {
  layout: {
    type: 'spring' as const,
    stiffness: 320,
    damping: 32,
    mass: 0.9,
  },
};

function statusBadge(status: ScoreboardConnectionStatus) {
  switch (status) {
    case 'live':
      return { label: 'Ao vivo', dotClass: 'bg-green-500' };
    case 'reconnecting':
      return {
        label: 'Reconectando…',
        dotClass: 'bg-amber-500 animate-pulse',
      };
    case 'paused':
      return { label: 'Pausado', dotClass: 'bg-gray-400' };
    default:
      return { label: 'Conectando…', dotClass: 'bg-blue-500 animate-pulse' };
  }
}

function formatTaskTime(iso: string): string {
  return new Intl.DateTimeFormat('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    timeZone: 'America/Sao_Paulo',
  }).format(new Date(iso));
}

function formatTaskDateTime(iso: string): string {
  return new Intl.DateTimeFormat('pt-BR', {
    dateStyle: 'short',
    timeStyle: 'medium',
    timeZone: 'America/Sao_Paulo',
  }).format(new Date(iso));
}

function TaskRow({
  contestId,
  task,
  onTaskUpdated,
}: {
  contestId: string;
  task: BalloonTaskDTO;
  onTaskUpdated: (task: BalloonTaskDTO) => void;
}) {
  const [rowError, setRowError] = useState<string | null>(null);

  const { execute, isPending } = useAction(toggleBalloonTaskAction, {
    onSuccess: ({ data }) => {
      setRowError(null);
      if (data?.task) {
        onTaskUpdated(data.task);
      }
    },
    onError: ({ error }) => {
      const validationMessage = error.validationErrors?._errors?.[0];
      setRowError(
        validationMessage ?? error.serverError ?? 'Erro ao atualizar tarefa'
      );
    },
  });

  function handleToggle() {
    setRowError(null);
    execute({
      contestId,
      taskId: task.id,
      delivered: !task.delivered,
    });
  }

  return (
    <motion.tr
      layout='position'
      transition={ROW_LAYOUT_TRANSITION}
      data-slot='table-row'
      className={cn(
        'relative transition-colors duration-300',
        task.delivered ? 'bg-muted/30' : 'bg-white hover:bg-muted/30'
      )}
    >
      <TableCell className='text-center'>
        <span
          className='inline-flex items-center justify-center'
          title={`Cor: ${task.balloonColor.toUpperCase()} • Questão ${task.questionOrder}`}
        >
          <Balloon color={task.balloonColor} />
        </span>
      </TableCell>

      <TableCell className='text-center font-mono font-bold text-muted-foreground'>
        #{task.sequenceNumber}
      </TableCell>

      <TableCell className='whitespace-normal'>
        <div className='flex flex-col gap-0.5'>
          <div className='flex flex-wrap items-center gap-2'>
            <span
              className={cn(
                'font-medium text-base',
                task.delivered && 'line-through text-muted-foreground'
              )}
            >
              {task.studentName} levantou um balão
            </span>
            {task.delivered && (
              <span className='inline-flex items-center rounded-full bg-green-100 px-2 py-0.5 text-xs font-semibold text-green-700'>
                Entregue
              </span>
            )}
          </div>
          <span className='text-xs text-muted-foreground'>
            Questão {task.questionOrder} — {task.questionTitle}
            {task.studentSchoolClass
              ? ` • Turma ${task.studentSchoolClass}`
              : ''}
          </span>
          {rowError && (
            <span className='text-xs text-destructive mt-0.5'>{rowError}</span>
          )}
        </div>
      </TableCell>

      <TableCell className='text-center'>
        <div className='flex flex-col items-center'>
          <span
            className='font-mono font-medium'
            title={formatTaskDateTime(task.createdAt)}
          >
            {formatTaskTime(task.createdAt)}
          </span>
          {task.delivered && task.deliveredAt && (
            <span
              className='text-xs text-muted-foreground font-mono'
              title={`Entregue em ${formatTaskDateTime(task.deliveredAt)}`}
            >
              Entregue às {formatTaskTime(task.deliveredAt)}
            </span>
          )}
        </div>
      </TableCell>

      <TableCell className='text-right'>
        <div className='flex justify-end'>
          {task.delivered ? (
            <Button
              type='button'
              size='sm'
              disabled={isPending}
              onClick={handleToggle}
              className='bg-red-600 hover:bg-red-700 text-white cursor-pointer min-w-36'
            >
              {isPending ? (
                <>
                  <Spinner />
                  <span>Desfazendo...</span>
                </>
              ) : (
                <>
                  <IconArrowBackUp className='w-4 h-4' />
                  <span>Desfazer entrega</span>
                </>
              )}
            </Button>
          ) : (
            <Button
              type='button'
              size='sm'
              disabled={isPending}
              onClick={handleToggle}
              className='bg-green-600 hover:bg-green-700 text-white cursor-pointer min-w-36'
            >
              {isPending ? (
                <>
                  <Spinner />
                  <span>Confirmando...</span>
                </>
              ) : (
                <>
                  <IconCheck className='w-4 h-4' />
                  <span>Entregar balão</span>
                </>
              )}
            </Button>
          )}
        </div>
      </TableCell>
    </motion.tr>
  );
}

export default function TasksBoard({
  contestId,
  initialContestName,
  initialContestSlug,
  initialScheduleVersion,
  initialTasks,
  initialVersion,
}: {
  contestId: string;
  initialContestName: string;
  initialContestSlug: string;
  initialScheduleVersion: string;
  initialTasks: BalloonTaskDTO[];
  initialVersion: string;
}) {
  const router = useRouter();
  const [filter, setFilter] = useState<TaskFilter>('all');
  const currentSlugRef = useRef(initialContestSlug);

  useEffect(() => {
    currentSlugRef.current = initialContestSlug;
  }, [initialContestSlug]);

  const handleScheduleChange = useCallback(
    (next: ContestScheduleSnapshotDTO) => {
      if (next.slug && next.slug !== currentSlugRef.current) {
        currentSlugRef.current = next.slug;
        router.replace(`/admin/contest/${next.slug}/tasks`);
      }
    },
    [router]
  );

  const {
    tasks,
    schedule,
    connectionStatus,
    lastUpdate,
    applyLocalTaskUpdate,
  } = useTasksStream({
    contestId,
    initialTasks,
    initialVersion,
    initialScheduleVersion,
    onScheduleChange: handleScheduleChange,
  });

  const contestName = schedule?.name ?? initialContestName;
  const contestSlug = schedule?.slug ?? initialContestSlug;

  const sortedTasks = useMemo(() => {
    return tasks.slice().sort((a, b) => {
      if (a.delivered !== b.delivered) {
        return a.delivered ? 1 : -1;
      }
      if (!a.delivered) {
        return a.sequenceNumber - b.sequenceNumber;
      }
      const aTime = a.deliveredAt ? Date.parse(a.deliveredAt) : 0;
      const bTime = b.deliveredAt ? Date.parse(b.deliveredAt) : 0;
      if (bTime !== aTime) {
        return bTime - aTime;
      }
      return b.sequenceNumber - a.sequenceNumber;
    });
  }, [tasks]);

  const { totalCount, pendingCount, deliveredCount } = useMemo(() => {
    let pending = 0;
    let delivered = 0;
    for (const task of sortedTasks) {
      if (task.delivered) {
        delivered += 1;
      } else {
        pending += 1;
      }
    }
    return {
      totalCount: sortedTasks.length,
      pendingCount: pending,
      deliveredCount: delivered,
    };
  }, [sortedTasks]);

  const visibleTasks = useMemo(() => {
    if (filter === 'pending') {
      return sortedTasks.filter((task) => !task.delivered);
    }
    if (filter === 'delivered') {
      return sortedTasks.filter((task) => task.delivered);
    }
    return sortedTasks;
  }, [filter, sortedTasks]);

  const badge = statusBadge(connectionStatus);

  return (
    <>
      <Section>
        <Link
          href={`/admin/contest/${contestSlug}`}
          className='flex w-max items-center cursor-pointer hover:font-bold'
        >
          <IconArrowBadgeLeftFilled /> Voltar para Competição
        </Link>
      </Section>

      <Section>
        <BoxContainer className='flex flex-col md:flex-row md:items-center md:justify-between gap-4'>
          <div className='space-y-1'>
            <div className='flex items-center gap-2'>
              <IconChecklist className='w-6 h-6' />
              <h1 className='font-bold text-2xl sm:text-3xl'>
                Histórico de Tarefas
              </h1>
            </div>
            <p className='text-sm text-muted-foreground'>{contestName}</p>
          </div>

          <div className='flex flex-wrap items-center gap-2'>
            <Button
              type='button'
              size='sm'
              variant={filter === 'all' ? 'default' : 'outline'}
              className={cn(
                'cursor-pointer',
                filter === 'all' && 'bg-purple-900 hover:bg-purple-950'
              )}
              onClick={() => setFilter('all')}
            >
              Todas ({totalCount})
            </Button>
            <Button
              type='button'
              size='sm'
              variant={filter === 'pending' ? 'default' : 'outline'}
              className={cn(
                'cursor-pointer',
                filter === 'pending' && 'bg-amber-600 hover:bg-amber-700'
              )}
              onClick={() => setFilter('pending')}
            >
              Pendentes ({pendingCount})
            </Button>
            <Button
              type='button'
              size='sm'
              variant={filter === 'delivered' ? 'default' : 'outline'}
              className={cn(
                'cursor-pointer',
                filter === 'delivered' && 'bg-green-600 hover:bg-green-700'
              )}
              onClick={() => setFilter('delivered')}
            >
              Entregues ({deliveredCount})
            </Button>
          </div>
        </BoxContainer>
      </Section>

      <Section>
        <MotionConfig reducedMotion='user'>
          <Table className='bg-white border border-gray-400 text-base border-separate border-spacing-0'>
            <TableCaption>
              <span className='inline-flex items-center gap-3'>
                <span className='inline-flex items-center gap-1.5 font-medium'>
                  <span
                    className={`inline-block h-2 w-2 rounded-full ${badge.dotClass}`}
                  />
                  {badge.label}
                </span>
                <span>• Última atualização: {lastUpdate ?? '—'}</span>
              </span>
            </TableCaption>

            <TableHeader>
              <TableRow className='bg-purple-900 hover:bg-purple-900! cursor-default'>
                <TableHead className='w-20 text-center text-white font-bold'>
                  Balão
                </TableHead>
                <TableHead className='w-24 text-center text-white font-bold'>
                  ID
                </TableHead>
                <TableHead className='text-left text-white font-bold'>
                  Tarefa
                </TableHead>
                <TableHead className='w-36 text-center text-white font-bold'>
                  Horário
                </TableHead>
                <TableHead className='w-44 text-right text-white font-bold'>
                  Ação
                </TableHead>
              </TableRow>
            </TableHeader>

            <TableBody className='[&_td]:border-b [&_tr:last-child_td]:border-b-0'>
              {visibleTasks.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={5}
                    className='py-8 text-center text-muted-foreground'
                  >
                    {filter === 'pending'
                      ? 'Nenhum balão pendente de entrega.'
                      : filter === 'delivered'
                        ? 'Nenhum balão entregue ainda.'
                        : 'Nenhuma tarefa registrada até o momento.'}
                  </TableCell>
                </TableRow>
              ) : (
                visibleTasks.map((task) => (
                  <TaskRow
                    key={task.id}
                    contestId={contestId}
                    task={task}
                    onTaskUpdated={applyLocalTaskUpdate}
                  />
                ))
              )}
            </TableBody>
          </Table>
        </MotionConfig>
      </Section>
    </>
  );
}
