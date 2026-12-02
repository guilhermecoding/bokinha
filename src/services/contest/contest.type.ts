export type ContestSummaryDTO = {
  id: string;
  name: string;
  slug: string;
  startTime: string;
  endTime: string;
  createdAt: string;
  updatedAt: string;
};

export type ContestDetailDTO = ContestSummaryDTO & {
  questionCount: number;
};

export type ContestScheduleDTO = {
  id: string;
  name: string;
  slug: string;
  startTime: string;
  endTime: string;
};

export type ContestScheduleSnapshotDTO = ContestScheduleDTO & {
  scheduleVersion: string;
  serverNow: string;
};

export type CreateContestServiceInput = {
  name: string;
  adminPassword: string;
  startTime: string;
  endTime: string;
};

export type UpdateContestServiceInput = {
  contestId: string;
  name: string;
  adminPassword?: string;
  startTime: string;
  endTime: string;
};

export type UpdateContestResult = {
  contest: ContestDetailDTO;
  previousSlug: string;
  slugChanged: boolean;
};

export type DeleteContestResult = {
  id: string;
  slug: string;
};
