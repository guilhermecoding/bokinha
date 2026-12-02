import { AuthOptions, getServerSession, Session } from 'next-auth';
import Credentials from 'next-auth/providers/credentials';
import { redirect } from 'next/navigation';
import { Role } from '../../generated/prisma/enums';
import {
  authenticateUser,
  getUserContestMembership,
} from '@/services/user/user.service';

export const authOptions: AuthOptions = {
  providers: [
    Credentials({
      name: 'credentials',
      credentials: {
        email: {},
        password: {},
        userId: {},
      },
      async authorize(credentials) {
        return authenticateUser(
          credentials?.email ?? '',
          credentials?.password ?? '',
          credentials?.userId || undefined
        );
      },
    }),
  ],
  pages: {
    signIn: '/login',
  },
  session: {
    strategy: 'jwt',
  },
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.role = user.role;
        token.contestSlug = user.contestSlug;
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = token.sub!;
        session.user.role = token.role as string;
        session.user.contestSlug = (token.contestSlug as string) ?? '';
      }
      return session;
    },
  },
};

export async function getAuthSession(): Promise<Session | null> {
  return getServerSession(authOptions);
}

export async function requireAuthSession(): Promise<Session> {
  const session = await getAuthSession();

  if (!session?.user?.id || !session.user.email) {
    redirect('/login');
  }

  return session;
}

export async function requireAdminSession(): Promise<Session> {
  const session = await requireAuthSession();

  if (session.user.role !== Role.ADMIN) {
    redirect(
      session.user.contestSlug ? `/team/${session.user.contestSlug}` : '/login'
    );
  }

  return session;
}

export async function requireStudentSession(
  expectedContestSlug?: string
): Promise<Session> {
  const session = await requireAuthSession();

  if (session.user.role === Role.ADMIN) {
    redirect('/admin');
  }

  if (
    expectedContestSlug &&
    session.user.contestSlug !== expectedContestSlug
  ) {
    const membership = await getUserContestMembership(session.user.id);
    if (membership?.contestSlug === expectedContestSlug) {
      return session;
    }

    if (membership?.contestSlug) {
      redirect(`/team/${membership.contestSlug}`);
    }

    if (session.user.contestSlug) {
      redirect(`/team/${session.user.contestSlug}`);
    }
  }

  return session;
}
