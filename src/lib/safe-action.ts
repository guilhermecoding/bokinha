import { createSafeActionClient } from 'next-safe-action';
import z from 'zod';
import { Role } from '../../generated/prisma/enums';
import { getAuthSession } from './auth';
import { AppError, ForbiddenError, UnauthorizedError } from './errors';
import log from './log';

const APP_NAME = 'safe-action';

export const actionClient = createSafeActionClient({
  defineMetadataSchema: () =>
    z.object({
      actionName: z.string(),
    }),
  handleServerError: (error, utils) => {
    if (error instanceof AppError) {
      log(APP_NAME, 'WARNING', error.message, {
        actionName: utils.metadata?.actionName,
        code: error.code,
        field: error.field,
      });
      return error.message;
    }

    log(APP_NAME, 'ERROR', 'Erro inesperado ao executar Server Action', {
      actionName: utils.metadata?.actionName,
      error: error instanceof Error ? error.message : String(error),
    });
    return 'Ocorreu um erro interno. Tente novamente.';
  },
}).use(async ({ next, metadata }) => {
  log(APP_NAME, 'INFO', 'Executando Server Action', {
    actionName: metadata.actionName,
  });

  try {
    return await next();
  } catch (error) {
    if (error instanceof Error && 'digest' in error) {
      throw error;
    }
    throw error;
  }
});

export const authActionClient = actionClient.use(async ({ next }) => {
  const session = await getAuthSession();

  if (!session?.user?.id || !session.user.email) {
    throw new UnauthorizedError('Usuário não autenticado.');
  }

  return next({
    ctx: {
      user: {
        id: session.user.id,
        name: session.user.name ?? '',
        email: session.user.email,
        role: session.user.role,
        contestSlug: session.user.contestSlug || null,
      },
    },
  });
});

export const adminActionClient = authActionClient.use(async ({ next, ctx }) => {
  if (ctx.user.role !== Role.ADMIN) {
    throw new ForbiddenError('Acesso restrito a administradores.');
  }

  return next({ ctx });
});

export const studentActionClient = authActionClient.use(async ({ next, ctx }) => {
  if (ctx.user.role !== Role.STUDENT) {
    throw new ForbiddenError('Acesso restrito a participantes.');
  }

  return next({ ctx });
});
