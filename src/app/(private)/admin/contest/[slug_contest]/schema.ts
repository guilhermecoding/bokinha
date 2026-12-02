import z from 'zod';

function validateContestDates(
  data: { startTime: string; endTime: string },
  ctx: z.RefinementCtx
) {
  const start = Date.parse(data.startTime);
  const end = Date.parse(data.endTime);

  if (!Number.isNaN(start) && !Number.isNaN(end) && end <= start) {
    ctx.addIssue({
      code: 'custom',
      message: 'Data de fim deve ser depois da data de início',
      path: ['endTime'],
    });
  }
}

const updateContestFields = {
  name: z.string().trim().min(1, 'Nome é obrigatório'),
  adminPassword: z
    .string()
    .refine((value) => value === '' || value.length >= 6, {
      message: 'Senha de admin deve ter ao menos 6 caracteres',
    }),
  startTime: z
    .string()
    .min(1, 'Data/hora de início é obrigatória')
    .refine((v) => !Number.isNaN(Date.parse(v)), {
      message: 'Data de início inválida',
    }),
  endTime: z
    .string()
    .min(1, 'Data/hora de fim é obrigatória')
    .refine((v) => !Number.isNaN(Date.parse(v)), {
      message: 'Data de fim inválida',
    }),
};

export const updateContestFormSchema = z
  .object(updateContestFields)
  .superRefine(validateContestDates);

export const updateContestSchema = z
  .object({
    ...updateContestFields,
    contestId: z.string().min(1, 'ID da competição é obrigatório'),
  })
  .superRefine(validateContestDates);

const createQuestionFields = {
  title: z.string().trim().min(1, 'Título é obrigatório'),
  order: z.number().int().nonnegative().optional(),
  balloonColor: z
    .string()
    .regex(/^#([0-9a-fA-F]{6})$/, 'Use hex (ex: #ff0000)'),
};

export const createQuestionFormSchema = z.object(createQuestionFields);

export const createQuestionSchema = z.object({
  ...createQuestionFields,
  contestId: z.string().min(1, 'ID da competição é obrigatório'),
});

export const deleteQuestionSchema = z.object({
  questionId: z.string().min(1, 'ID da questão é obrigatório'),
  contestId: z.string().min(1, 'ID da competição é obrigatório'),
});

const createStudentFields = {
  name: z.string().trim().min(1, 'Nome é obrigatório'),
  email: z.email('Email inválido'),
  password: z.string().min(6, 'Senha deve ter ao menos 6 caracteres'),
  schoolClass: z.string().optional(),
  age: z.number().int().positive().max(120, 'Idade inválida').optional(),
};

export const createStudentFormSchema = z.object(createStudentFields);

export const createStudentSchema = z.object({
  ...createStudentFields,
  contestId: z.string().min(1, 'ID da competição é obrigatório'),
});

export const deleteStudentSchema = z.object({
  studentId: z.string().min(1, 'ID do estudante é obrigatório'),
  contestId: z.string().min(1, 'ID da competição é obrigatório'),
});

const updateStudentFields = {
  name: z.string().trim().min(1, 'Nome é obrigatório'),
  email: z.email('Email inválido'),
  password: z
    .string()
    .refine((value) => value === '' || value.length >= 6, {
      message: 'Senha deve ter ao menos 6 caracteres',
    }),
  schoolClass: z.string().optional(),
  age: z.number().int().positive().max(120, 'Idade inválida').optional(),
};

export const updateStudentFormSchema = z.object(updateStudentFields);

export const updateStudentSchema = z.object({
  ...updateStudentFields,
  studentId: z.string().min(1, 'ID do estudante é obrigatório'),
  contestId: z.string().min(1, 'ID da competição é obrigatório'),
});

export const unsolveQuestionSchema = z.object({
  solvedQuestionId: z.string().min(1, 'ID da confirmação é obrigatório'),
  contestId: z.string().min(1, 'ID da competição é obrigatório'),
});

export type UpdateContestFormInput = z.infer<typeof updateContestFormSchema>;
export type CreateQuestionFormInput = z.infer<typeof createQuestionFormSchema>;
export type CreateStudentFormInput = z.infer<typeof createStudentFormSchema>;
export type UpdateStudentFormInput = z.infer<typeof updateStudentFormSchema>;
