import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

// Створює адміністратора або змінює пароль наявному.
async function main() {
  const email = process.env.ADMIN_EMAIL?.trim();
  const password = process.env.ADMIN_PASSWORD;

  if (!email || !password || password.length < 8) {
    throw new Error('Задай ADMIN_EMAIL та ADMIN_PASSWORD (щонайменше 8 символів)');
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const existing = await prisma.user.findUnique({ where: { email } });

  if (existing && existing.role !== 'Admin') {
    throw new Error(`${email} вже належить користувачу з роллю ${existing.role}`);
  }

  await prisma.user.upsert({
    where: { email },
    update: { passwordHash },
    create: { username: 'Адміністратор', email, passwordHash, role: 'Admin' }
  });

  console.log(existing ? 'Пароль адміністратора змінено' : 'Адміністратора створено');
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (e) => {
    console.error(e.message);
    await prisma.$disconnect();
    process.exit(1);
  });
