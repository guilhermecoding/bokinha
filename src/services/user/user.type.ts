import type { Role } from '../../../generated/prisma/enums';

export type AuthenticatedUserDTO = {
  id: string;
  name: string;
  email: string;
  role: Role;
  contestSlug?: string;
};

export type StudentDTO = {
  id: string;
  name: string;
  email: string;
  schoolClass: string | null;
  age: number | null;
  createdAt: string;
  updatedAt: string;
};

export type CreateStudentServiceInput = {
  name: string;
  email: string;
  password: string;
  schoolClass?: string | null;
  age?: number | null;
  contestId?: string | null;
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
