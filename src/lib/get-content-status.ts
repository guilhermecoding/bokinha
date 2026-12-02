export type ContestStatus = 'BEFORE' | 'RUNNING' | 'FINISHED';

/**
 * Retorna status do contest atual usando intervalo semiaberto [startMs, endMs).
 * @param start Timestamp ou ISO de início
 * @param end Timestamp ou ISO de encerramento
 * @param nowMs Timestamp de referência em ms (default: Date.now())
 * @returns Status do Contest
 */
export default function getContestStatus(
  start: Date | string,
  end: Date | string,
  nowMs: number = Date.now()
): ContestStatus {
  const startMs = (start instanceof Date ? start : new Date(start)).getTime();
  const endMs = (end instanceof Date ? end : new Date(end)).getTime();

  if (nowMs < startMs) return 'BEFORE';
  if (nowMs >= endMs) return 'FINISHED';
  return 'RUNNING';
}
