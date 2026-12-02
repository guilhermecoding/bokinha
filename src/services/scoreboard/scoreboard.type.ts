import type { QuestionDTO } from '@/services/question/question.type';

export type ScoreboardUserDTO = {
  id: string;
  name: string;
  email: string;
  schoolClass: string | null;
};

export type ScoreboardSolvedItemDTO = {
  id: string;
  questionId: string;
  solvedAt: string;
  balloonColor: string | null;
  order: number | null;
  title: string | null;
  balloonDelivered: boolean;
};

export type ScoreboardEntryDTO = {
  user: ScoreboardUserDTO;
  solvedCount: number;
  lastSolvedAt: string | null;
  solvedQuestions: ScoreboardSolvedItemDTO[];
};

export type ContestScoreboardDTO = {
  contest: {
    id: string;
    name: string;
  };
  scoreboard: ScoreboardEntryDTO[];
};

export type ScoreboardEventReason =
  | 'question_solved'
  | 'question_unsolved'
  | 'questions_changed'
  | 'students_changed'
  | 'contest_updated'
  | 'tasks_changed';

export type ScoreboardEventPayload = {
  eventId: string;
  contestId: string;
  reason: ScoreboardEventReason;
  timestamp: string;
};

export type ScoreboardSnapshotDTO = {
  contest: {
    id: string;
    name: string;
  };
  questions: QuestionDTO[];
  scoreboard: ScoreboardEntryDTO[];
  version: string;
  updatedAt: string;
};
