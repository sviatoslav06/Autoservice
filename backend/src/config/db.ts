import { PrismaClient } from '@prisma/client';

// Хеш пароля ніколи не потрапляє у відповідь, якщо його не попросили явно.
const createClient = () =>
  new PrismaClient({ omit: { user: { passwordHash: true } } });

type AppPrismaClient = ReturnType<typeof createClient>;

const globalForPrisma = globalThis as unknown as { prisma?: AppPrismaClient };

export const prisma = globalForPrisma.prisma ?? createClient();

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.prisma = prisma;
}
