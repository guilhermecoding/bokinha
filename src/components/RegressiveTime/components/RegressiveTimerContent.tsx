'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { cn } from '@/lib/utils';

interface ProgressBarTimerProps {
  max: number;
  value: number;
  min: number;
  gaugePrimaryColor: string;
  gaugeSecondaryColor: string;
  className?: string;
}

interface TimeLeft {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
}

function ProgressBarTimer({
  max = 100,
  min = 0,
  value = 0,
  gaugePrimaryColor,
  gaugeSecondaryColor,
  className,
}: ProgressBarTimerProps) {
  const circumference = 2 * Math.PI * 45;
  const percentPx = circumference / 100;
  const currentPercent = Math.round(((value - min) / (max - min)) * 100);

  return (
    <div
      className={cn('relative size-40 text-2xl font-semibold', className)}
      style={
        {
          '--circle-size': '100px',
          '--circumference': circumference,
          '--percent-to-px': `${percentPx}px`,
          '--gap-percent': '5',
          '--offset-factor': '0',
          '--transition-length': '1s',
          '--transition-step': '200ms',
          '--delay': '0s',
          '--percent-to-deg': '3.6deg',
          transform: 'translateZ(0)',
        } as React.CSSProperties
      }
    >
      <svg
        fill="none"
        className="size-full"
        strokeWidth="2"
        viewBox="0 0 100 100"
      >
        {currentPercent <= 90 && currentPercent >= 0 && (
          <circle
            cx="50"
            cy="50"
            r="45"
            strokeWidth="10"
            strokeDashoffset="0"
            strokeLinecap="round"
            strokeLinejoin="round"
            className=" opacity-100"
            style={
              {
                stroke: gaugeSecondaryColor,
                '--stroke-percent': 90 - currentPercent,
                '--offset-factor-secondary': 'calc(1 - var(--offset-factor))',
                strokeDasharray:
                  'calc(var(--stroke-percent) * var(--percent-to-px)) var(--circumference)',
                transform:
                  'rotate(calc(1turn - 90deg - (var(--gap-percent) * var(--percent-to-deg) * var(--offset-factor-secondary)))) scaleY(-1)',
                transition: 'all var(--transition-length) ease var(--delay)',
                transformOrigin:
                  'calc(var(--circle-size) / 2) calc(var(--circle-size) / 2)',
              } as React.CSSProperties
            }
          />
        )}
        <circle
          cx="50"
          cy="50"
          r="45"
          strokeWidth="10"
          strokeDashoffset="0"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="opacity-100"
          style={
            {
              stroke: gaugePrimaryColor,
              '--stroke-percent': currentPercent,
              strokeDasharray:
                'calc(var(--stroke-percent) * var(--percent-to-px)) var(--circumference)',
              transition:
                'var(--transition-length) ease var(--delay),stroke var(--transition-length) ease var(--delay)',
              transitionProperty: 'stroke-dasharray,transform',
              transform:
                'rotate(calc(-90deg + var(--gap-percent) * var(--offset-factor) * var(--percent-to-deg)))',
              transformOrigin:
                'calc(var(--circle-size) / 2) calc(var(--circle-size) / 2)',
            } as React.CSSProperties
          }
        />
      </svg>
      <span
        data-current-value={currentPercent}
        className="duration-(--transition-length) delay-(--delay) absolute inset-0 m-auto size-fit ease-linear animate-in fade-in"
      >
        {value}
      </span>
    </div>
  );
}

export interface RegressiveTimerContentProps {
  startDate: Date | string; // Data de início da competição
  clockOffsetMs?: number;
  onTimeExpired: () => void;
}

const calculateTimeLeft = (targetMs: number, nowMs: number): TimeLeft | null => {
  const difference = targetMs - nowMs;

  if (difference <= 0) {
    return null;
  }

  return {
    days: Math.floor(difference / (1000 * 60 * 60 * 24)),
    hours: Math.floor((difference / (1000 * 60 * 60)) % 24),
    minutes: Math.floor((difference / 1000 / 60) % 60),
    seconds: Math.floor((difference / 1000) % 60),
  };
};

type Label = 'day' | 'hour' | 'minute' | 'second';

type LabelsType = {
    [k in Label]: {
        singular: string;
        plural: string;
        max: number;
    };
}

const labelsType: LabelsType = {
    'day': {
        singular: 'dia',
        plural: 'dias',
        max: 30 // Ajuste se necessário, ou torne dinâmico
    },
    'hour': {
        singular: 'hora',
        plural: 'horas',
        max: 24
    },
    'minute': {
        singular: 'minuto',
        plural: 'minutos',
        max: 60
    },
    'second': {
        singular: 'segundo',
        plural: 'segundos',
        max: 60
    }
};

function ElementTimer({
    value,
    label
}: { value: number; label: Label }) {
    // Para dias, se o valor for maior que 'max', a barra pode parecer sempre cheia.
    // Considere ajustar 'max' para dias ou a lógica da ProgressBarTimer.
    const displayMax = labelsType[label].max;

    return (
        <div className="flex flex-col items-center gap-1">
            <ProgressBarTimer
                max={displayMax}
                min={0}
                value={value > displayMax && label === 'day' ? displayMax : value} // Garante que o valor não exceda o max visualmente para a barra
                gaugePrimaryColor="rgb(255, 255, 255)"
                gaugeSecondaryColor="rgba(0, 0, 0, 0.1)"
                className="w-14 h-14 sm:w-24 sm:h-24 text-xl sm:text-3xl"
            />
            <span className='text-md sm:text-xl'>
                {value === 1 ? labelsType[label].singular : labelsType[label].plural}
            </span>
        </div>
    );
}

export default function RegressiveTimerContent({
  startDate,
  clockOffsetMs = 0,
  onTimeExpired,
}: RegressiveTimerContentProps) {
  const targetMs = useMemo(
    () => (startDate instanceof Date ? startDate : new Date(startDate)).getTime(),
    [startDate]
  );
  const [timeLeft, setTimeLeft] = useState<TimeLeft | null>(null);
  const onTimeExpiredRef = useRef(onTimeExpired);
  const expiredTargetRef = useRef<number | null>(null);

  useEffect(() => {
    onTimeExpiredRef.current = onTimeExpired;
  }, [onTimeExpired]);

  useEffect(() => {
    const syncTick = () => {
      const nextTimeLeft = calculateTimeLeft(
        targetMs,
        Date.now() + clockOffsetMs
      );
      setTimeLeft(nextTimeLeft);

      if (!nextTimeLeft && expiredTargetRef.current !== targetMs) {
        expiredTargetRef.current = targetMs;
        onTimeExpiredRef.current();
      }
    };

    const handleVisibility = () => {
      if (!document.hidden) {
        syncTick();
      }
    };

    const initTimeout = setTimeout(syncTick, 0);
    const timer = setInterval(syncTick, 1000);
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      clearTimeout(initTimeout);
      clearInterval(timer);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [targetMs, clockOffsetMs]);

  if (timeLeft === null) {
    return <span>Só um instante...</span>;
  }

  return (
    <div className='flex flex-row gap-2'>
      <ElementTimer value={timeLeft.days} label='day' />
      <span className='text-2xl sm:text-4xl font-bold mt-3 sm:mt-6'>:</span>
      <ElementTimer value={timeLeft.hours} label='hour' />
      <span className='text-2xl sm:text-4xl font-bold mt-3 sm:mt-6'>:</span>
      <ElementTimer value={timeLeft.minutes} label='minute' />
      <span className='text-2xl sm:text-4xl font-bold mt-3 sm:mt-6'>:</span>
      <ElementTimer value={timeLeft.seconds} label='second' />
    </div>
  );
}