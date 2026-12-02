'use server';

import { adminActionClient } from '@/lib/safe-action';
import { listQuestionsByContest } from '@/services/question/question.service';
import { getContestScoreboard } from '@/services/scoreboard/scoreboard.service';
import { adminScoreboardSchema } from './schema';

export const getAdminScoreboardDataAction = adminActionClient
  .metadata({ actionName: 'getAdminScoreboardData' })
  .inputSchema(adminScoreboardSchema)
  .action(async ({ parsedInput }) => {
    const [questions, scoreboardData] = await Promise.all([
      listQuestionsByContest(parsedInput.contestId),
      getContestScoreboard(parsedInput.contestId),
    ]);

    return {
      questions,
      scoreboard: scoreboardData.scoreboard,
    };
  });
