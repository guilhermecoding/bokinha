export type QuestionDTO = {
  id: string;
  title: string;
  order: number;
  balloonColor: string;
  contestId: string;
};

export type TeamQuestionDTO = QuestionDTO & {
  done: boolean;
};

export type CreateQuestionServiceInput = {
  title: string;
  order?: number | null;
  balloonColor?: string | null;
  contestId: string;
};

export type DeleteQuestionResult = {
  id: string;
  contestId: string;
};

export type SolveQuestionServiceInput = {
  userId: string;
  questionId: string;
  adminPassword: string;
};

export type SolveQuestionResult = {
  solved: true;
  alreadySolved: boolean;
  questionId: string;
  contestId: string;
};

export type UnsolveQuestionServiceInput = {
  solvedQuestionId: string;
  contestId: string;
};

export type UnsolveQuestionResult = {
  solvedQuestionId: string;
  userId: string;
  questionId: string;
  contestId: string;
  hadDeliveredBalloon: boolean;
};
