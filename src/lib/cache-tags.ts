export const CACHE_TAGS = {
  contests: 'contests',
  contestById: (id: string) => `contest-id:${id}`,
  contestBySlug: (slug: string) => `contest-slug:${slug}`,
  contestQuestions: (contestId: string) => `contest-questions:${contestId}`,
  contestStudents: (contestId: string) => `contest-students:${contestId}`,
  contestScoreboard: (contestId: string) => `contest-scoreboard:${contestId}`,
  contestTasks: (contestId: string) => `contest-tasks:${contestId}`,
  userSolvedQuestions: (userId: string, contestId: string) =>
    `user-solved:${userId}:${contestId}`,
} as const;
