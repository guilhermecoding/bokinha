import z from 'zod';

export const createContestSchema = z
  .object({
    name: z.string().trim().min(1, 'Nome é obrigatório'),
    adminPassword: z
      .string()
      .min(6, 'Senha de admin deve ter ao menos 6 caracteres'),
    startTime: z
      .string()
      .min(1, 'Data/hora de início é obrigatória')
      .refine((val) => !Number.isNaN(Date.parse(val)), {
        message: 'Data de início inválida',
      }),
    endTime: z
      .string()
      .min(1, 'Data/hora de fim é obrigatória')
      .refine((val) => !Number.isNaN(Date.parse(val)), {
        message: 'Data de fim inválida',
      }),
  })
  .superRefine((data, ctx) => {
    const start = Date.parse(data.startTime);
    const end = Date.parse(data.endTime);

    if (!Number.isNaN(start) && !Number.isNaN(end) && end <= start) {
      ctx.addIssue({
        code: 'custom',
        message: 'Data de fim deve ser depois da data de início',
        path: ['endTime'],
      });
    }
  });

export const deleteContestSchema = z.object({
  id: z.string().min(1, 'ID da competição é obrigatório'),
});

export type CreateContestInput = z.infer<typeof createContestSchema>;
export type DeleteContestInput = z.infer<typeof deleteContestSchema>;
