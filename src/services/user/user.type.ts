import type { ContestStatus } from '@/lib/get-content-status';
import type { Role } from '../../../generated/prisma/enums';

export type AuthenticatedUserDTO = {
  id: string;
  name: string;
  email: string;
  role: Role;
  contestSlug?: string;
};

export type LoginAccountOptionDTO = {
  userId: string;
  role: Role;
  contestId: string | null;
  contestName: string | null;
  contestSlug: string | null;
  contestStatus: ContestStatus | null;
  contestStartTime: string | null;
  contestEndTime: string | null;
};

export type ResolveLoginAccountsResult =
  | { status: 'authenticated'; option: LoginAccountOptionDTO }
  | { status: 'multiple'; options: LoginAccountOptionDTO[] };

export type StudentSolvedQuestionDTO = {
  solvedQuestionId: string;
  questionId: string;
  questionTitle: string;
  questionOrder: number;
  balloonColor: string;
  solvedAt: string;
  balloonDelivered: boolean;
};

export type StudentDTO = {
  id: string;
  name: string;
  email: string;
  schoolClass: string | null;
  age: number | null;
  createdAt: string;
  updatedAt: string;
  solvedQuestions: StudentSolvedQuestionDTO[];
};

export type CreateStudentServiceInput = {
  name: string;
  email: string;
  password: string;
  schoolClass?: string | null;
  age?: number | null;
  contestId?: string | null;
};

export type UpdateStudentServiceInput = {
  studentId: string;
  contestId: string;
  name: string;
  email: string;
  password?: string;
  schoolClass?: string | null;
  age?: number | null;
};

export type DeleteStudentResult = {
  id: string;
  contestId: string | null;
};

export type UserContestMembershipDTO = {
  id: string;
  contestId: string | null;
  contestSlug: string | null;
  role: Role;
};
