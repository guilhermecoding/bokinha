'use server';

import { updateTag } from 'next/cache';
import { returnValidationErrors } from 'next-safe-action';
import { CACHE_TAGS } from '@/lib/cache-tags';
import { ConflictError } from '@/lib/errors';
import { adminActionClient } from '@/lib/safe-action';
import { publishScoreboardEvent } from '@/lib/scoreboard-events';
import { updateContest } from '@/services/contest/contest.service';
import {
  createQuestion,
  deleteQuestion,
  unsolveQuestionByAdmin,
} from '@/services/question/question.service';
import {
  createStudent,
  deleteStudent,
  updateStudent,
} from '@/services/user/user.service';
import {
  createQuestionSchema,
  createStudentSchema,
  deleteQuestionSchema,
  deleteStudentSchema,
  unsolveQuestionSchema,
  updateContestSchema,
  updateStudentSchema,
} from './schema';

export const updateContestAction = adminActionClient
  .metadata({ actionName: 'updateContest' })
  .inputSchema(updateContestSchema)
  .action(async ({ parsedInput }) => {
    const result = await updateContest(parsedInput);

    updateTag(CACHE_TAGS.contests);
    updateTag(CACHE_TAGS.contestById(result.contest.id));
    updateTag(CACHE_TAGS.contestBySlug(result.previousSlug));
    if (result.slugChanged) {
      updateTag(CACHE_TAGS.contestBySlug(result.contest.slug));
    }

    await publishScoreboardEvent({
      contestId: result.contest.id,
      reason: 'contest_updated',
    });

    return {
      contest: result.contest,
      slugChanged: result.slugChanged,
    };
  });

export const createQuestionAction = adminActionClient
  .metadata({ actionName: 'createQuestion' })
  .inputSchema(createQuestionSchema)
  .action(async ({ parsedInput }) => {
    const question = await createQuestion(parsedInput);

    updateTag(CACHE_TAGS.contestQuestions(parsedInput.contestId));
    updateTag(CACHE_TAGS.contestScoreboard(parsedInput.contestId));
    await publishScoreboardEvent({
      contestId: parsedInput.contestId,
      reason: 'questions_changed',
    });

    return { question };
  });

export const deleteQuestionAction = adminActionClient
  .metadata({ actionName: 'deleteQuestion' })
  .inputSchema(deleteQuestionSchema)
  .action(async ({ parsedInput }) => {
    const deleted = await deleteQuestion(parsedInput.questionId);

    updateTag(CACHE_TAGS.contestQuestions(deleted.contestId));
    updateTag(CACHE_TAGS.contestScoreboard(deleted.contestId));
    updateTag(CACHE_TAGS.contestTasks(deleted.contestId));
    await publishScoreboardEvent({
      contestId: deleted.contestId,
      reason: 'questions_changed',
    });

    return { id: deleted.id };
  });

export const createStudentAction = adminActionClient
  .metadata({ actionName: 'createStudent' })
  .inputSchema(createStudentSchema)
  .action(async ({ parsedInput }) => {
    try {
      const student = await createStudent(parsedInput);

      updateTag(CACHE_TAGS.contestStudents(parsedInput.contestId));
      updateTag(CACHE_TAGS.contestScoreboard(parsedInput.contestId));
      await publishScoreboardEvent({
        contestId: parsedInput.contestId,
        reason: 'students_changed',
      });

      return { student };
    } catch (error) {
      if (error instanceof ConflictError && error.field === 'email') {
        returnValidationErrors(createStudentSchema, {
          email: { _errors: [error.message] },
        });
      }
      throw error;
    }
  });

export const deleteStudentAction = adminActionClient
  .metadata({ actionName: 'deleteStudent' })
  .inputSchema(deleteStudentSchema)
  .action(async ({ parsedInput }) => {
    const deleted = await deleteStudent(parsedInput.studentId);
    const targetContestId = deleted.contestId ?? parsedInput.contestId;

    updateTag(CACHE_TAGS.contestStudents(targetContestId));
    updateTag(CACHE_TAGS.contestScoreboard(targetContestId));
    updateTag(CACHE_TAGS.contestTasks(targetContestId));
    await publishScoreboardEvent({
      contestId: targetContestId,
      reason: 'students_changed',
    });

    return { id: deleted.id };
  });

export const updateStudentAction = adminActionClient
  .metadata({ actionName: 'updateStudent' })
  .inputSchema(updateStudentSchema)
  .action(async ({ parsedInput }) => {
    try {
      const student = await updateStudent(parsedInput);

      updateTag(CACHE_TAGS.contestStudents(parsedInput.contestId));
      updateTag(CACHE_TAGS.contestScoreboard(parsedInput.contestId));
      updateTag(CACHE_TAGS.contestTasks(parsedInput.contestId));
      await publishScoreboardEvent({
        contestId: parsedInput.contestId,
        reason: 'students_changed',
      });

      return { student };
    } catch (error) {
      if (error instanceof ConflictError && error.field === 'email') {
        returnValidationErrors(updateStudentSchema, {
          email: { _errors: [error.message] },
        });
      }
      throw error;
    }
  });

export const unsolveQuestionAction = adminActionClient
  .metadata({ actionName: 'unsolveQuestion' })
  .inputSchema(unsolveQuestionSchema)
  .action(async ({ parsedInput }) => {
    const result = await unsolveQuestionByAdmin(parsedInput);

    updateTag(CACHE_TAGS.userSolvedQuestions(result.userId, result.contestId));
    updateTag(CACHE_TAGS.contestStudents(result.contestId));
    updateTag(CACHE_TAGS.contestScoreboard(result.contestId));
    updateTag(CACHE_TAGS.contestTasks(result.contestId));
    await publishScoreboardEvent({
      contestId: result.contestId,
      reason: 'question_unsolved',
    });

    return result;
  });
