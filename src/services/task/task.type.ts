export type BalloonTaskDTO = {
  id: string;
  sequenceNumber: number;
  contestId: string;
  solvedQuestionId: string;
  studentId: string;
  studentName: string;
  studentSchoolClass: string | null;
  questionId: string;
  questionTitle: string;
  questionOrder: number;
  balloonColor: string;
  delivered: boolean;
  deliveredAt: string | null;
  createdAt: string;
};

export type BalloonTasksSnapshotDTO = {
  contest: {
    id: string;
    name: string;
    slug: string;
  };
  tasks: BalloonTaskDTO[];
  version: string;
  updatedAt: string;
};

export type ToggleBalloonTaskServiceInput = {
  contestId: string;
  taskId: string;
  delivered: boolean;
};
