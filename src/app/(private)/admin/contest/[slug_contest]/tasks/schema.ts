import z from 'zod';

export const toggleBalloonTaskSchema = z.object({
  contestId: z.string().min(1, 'ID da competição é obrigatório'),
  taskId: z.string().min(1, 'ID da tarefa é obrigatório'),
  delivered: z.boolean(),
});

export type ToggleBalloonTaskInput = z.infer<typeof toggleBalloonTaskSchema>;
