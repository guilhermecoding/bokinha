'use server';

import { updateTag } from 'next/cache';
import { CACHE_TAGS } from '@/lib/cache-tags';
import { adminActionClient } from '@/lib/safe-action';
import { publishScoreboardEvent } from '@/lib/scoreboard-events';
import { toggleBalloonTaskDelivery } from '@/services/task/task.service';
import { toggleBalloonTaskSchema } from './schema';

export const toggleBalloonTaskAction = adminActionClient
  .metadata({ actionName: 'toggleBalloonTask' })
  .inputSchema(toggleBalloonTaskSchema)
  .action(async ({ parsedInput }) => {
    const task = await toggleBalloonTaskDelivery(parsedInput);

    updateTag(CACHE_TAGS.contestTasks(parsedInput.contestId));
    await publishScoreboardEvent({
      contestId: parsedInput.contestId,
      reason: 'tasks_changed',
    });

    return { task };
  });
