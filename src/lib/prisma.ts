import { Pool, type PoolConfig } from 'pg';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../../generated/prisma/client';

const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient;
  pgPool?: Pool;
};

function resolvePoolMax(): number {
  const configured = Number(process.env.PG_POOL_MAX);
  if (Number.isInteger(configured) && configured >= 1 && configured <= 50) {
    return configured;
  }
  return process.env.VERCEL ? 2 : 5;
}

function createPool(): Pool {
  const config: PoolConfig = {
    connectionString: process.env.DATABASE_URL,
    max: resolvePoolMax(),
    idleTimeoutMillis: process.env.VERCEL ? 5_000 : 10_000,
    connectionTimeoutMillis: 10_000,
    allowExitOnIdle: true,
  };

  const pool = new Pool(config);
  pool.on('error', (err) => {
    console.error('[prisma-pg-pool] Idle client error:', err.message);
  });

  return pool;
}

const pool = globalForPrisma.pgPool ?? createPool();
const adapter = new PrismaPg(pool);
const prisma = globalForPrisma.prisma ?? new PrismaClient({ adapter });

globalForPrisma.pgPool = pool;
globalForPrisma.prisma = prisma;

export default prisma;
