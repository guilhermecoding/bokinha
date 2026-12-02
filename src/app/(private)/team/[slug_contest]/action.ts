'use server';

import { updateTag } from 'next/cache';
import { returnValidationErrors } from 'next-safe-action';
import { CACHE_TAGS } from '@/lib/cache-tags';
import { ForbiddenError, InvalidCredentialsError } from '@/lib/errors';
import { studentActionClient } from '@/lib/safe-action';
import { publishScoreboardEvent } from '@/lib/scoreboard-events';
import {
  listTeamQuestionsWithSolvedState,
  solveQuestionWithAdminPassword,
} from '@/services/question/question.service';
import { getUserContestMembership } from '@/services/user/user.service';
import { refreshTeamContestSchema, solveQuestionSchema } from './schema';

export const solveQuestionAction = studentActionClient
  .metadata({ actionName: 'solveQuestion' })
  .inputSchema(solveQuestionSchema)
  .action(async ({ parsedInput, ctx }) => {
    try {
      const result = await solveQuestionWithAdminPassword({
        userId: ctx.user.id,
        questionId: parsedInput.questionId,
        adminPassword: parsedInput.adminPassword,
      });

      updateTag(
        CACHE_TAGS.userSolvedQuestions(ctx.user.id, result.contestId)
      );
      updateTag(CACHE_TAGS.contestScoreboard(result.contestId));

      if (!result.alreadySolved) {
        await publishScoreboardEvent({
          contestId: result.contestId,
          reason: 'question_solved',
        });
      }

      return result;
    } catch (error) {
      if (
        error instanceof InvalidCredentialsError &&
        error.field === 'adminPassword'
      ) {
        returnValidationErrors(solveQuestionSchema, {
          adminPassword: { _errors: [error.message] },
        });
      }
      throw error;
    }
  });

export const getTeamQuestionsAction = studentActionClient
  .metadata({ actionName: 'getTeamQuestions' })
  .inputSchema(refreshTeamContestSchema)
  .action(async ({ parsedInput, ctx }) => {
    const membership = await getUserContestMembership(ctx.user.id);
    if (!membership || membership.contestId !== parsedInput.contestId) {
      throw new ForbiddenError('Usuário não participa desta competição');
    }

    const questions = await listTeamQuestionsWithSolvedState(
      ctx.user.id,
      parsedInput.contestId
    );

    return { questions };
  });
