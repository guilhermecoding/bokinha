import z from 'zod';

export const adminScoreboardSchema = z.object({
  contestId: z.string().min(1, 'ID da competição obrigatório'),
});

export type AdminScoreboardInput = z.infer<typeof adminScoreboardSchema>;
