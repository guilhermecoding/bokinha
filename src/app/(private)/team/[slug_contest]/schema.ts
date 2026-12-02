import z from 'zod';

export const solveQuestionSchema = z.object({
  questionId: z.string().min(1, 'ID da questão obrigatório'),
  adminPassword: z
    .string()
    .min(1, 'Informe a senha de administrador')
    .refine((val) => val.trim().length > 0, {
      message: 'Informe a senha de administrador',
    }),
});

export const refreshTeamContestSchema = z.object({
  contestId: z.string().min(1, 'ID da competição obrigatório'),
});

export type SolveQuestionInput = z.infer<typeof solveQuestionSchema>;
export type RefreshTeamContestInput = z.infer<typeof refreshTeamContestSchema>;
