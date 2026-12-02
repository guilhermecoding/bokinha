export type ContestStatus = 'BEFORE' | 'RUNNING' | 'FINISHED';

/**
 * Retorna status do contest atual.
 * @param start Timestamp ou ISO de início
 * @param end Timestamp ou ISO de encerramento
 * @returns Status do Contest
 */
export default function getContestStatus(
  start: Date | string,
  end: Date | string
): ContestStatus {
  const now = new Date();
  const startDate = start instanceof Date ? start : new Date(start);
  const endDate = end instanceof Date ? end : new Date(end);

  if (now < startDate) return 'BEFORE';
  if (now > endDate) return 'FINISHED';
  return 'RUNNING';
}
