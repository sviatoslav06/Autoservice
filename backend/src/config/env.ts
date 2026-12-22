import dotenv from 'dotenv';
dotenv.config();

// Хостинг зазвичай працює в UTC, а менеджер вводить місцевий час.
// Фіксуємо пояс СТО до першого звернення до Date.
process.env.TZ = process.env.SHOP_TIMEZONE || 'Europe/Kyiv';

// Ці значення лежали у публічному репозиторії, тому секретами вже не є.
const LEAKED_SECRETS = new Set([
  'supersecretkeychangeinproduction2026',
  'your_jwt_secret_here'
]);

function requireJwtSecret() {
  const secret = process.env.JWT_SECRET;

  if (!secret || LEAKED_SECRETS.has(secret)) {
    throw new Error(
      'JWT_SECRET не заданий або взятий із прикладу. Задай власне випадкове значення у змінних середовища.'
    );
  }

  return secret;
}

export const config = {
  port: process.env.PORT || 5001,
  jwtSecret: requireJwtSecret(),
  jwtExpiresIn: '24h'
};
