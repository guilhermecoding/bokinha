import z from 'zod';

export const teamScoreboardSchema = z.object({
  contestId: z.string().min(1, 'ID da competição obrigatório'),
});

export type TeamScoreboardInput = z.infer<typeof teamScoreboardSchema>;
