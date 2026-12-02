'use server';

import { updateTag } from 'next/cache';
import { CACHE_TAGS } from '@/lib/cache-tags';
import { adminActionClient } from '@/lib/safe-action';
import {
  createContest,
  deleteContest,
} from '@/services/contest/contest.service';
import { createContestSchema, deleteContestSchema } from './schema';

export const createContestAction = adminActionClient
  .metadata({ actionName: 'createContest' })
  .inputSchema(createContestSchema)
  .action(async ({ parsedInput }) => {
    const contest = await createContest(parsedInput);
    updateTag(CACHE_TAGS.contests);
    return { contest };
  });

export const deleteContestAction = adminActionClient
  .metadata({ actionName: 'deleteContest' })
  .inputSchema(deleteContestSchema)
  .action(async ({ parsedInput }) => {
    const deleted = await deleteContest(parsedInput.id);

    updateTag(CACHE_TAGS.contests);
    updateTag(CACHE_TAGS.contestById(deleted.id));
    updateTag(CACHE_TAGS.contestBySlug(deleted.slug));
    updateTag(CACHE_TAGS.contestQuestions(deleted.id));
    updateTag(CACHE_TAGS.contestStudents(deleted.id));
    updateTag(CACHE_TAGS.contestScoreboard(deleted.id));

    return { id: deleted.id };
  });
