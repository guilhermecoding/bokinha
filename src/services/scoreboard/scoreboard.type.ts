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
