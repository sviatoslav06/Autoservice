import { rateLimit } from 'express-rate-limit';

/** Рахує лише невдалі спроби, щоб не заважати СТО, яке працює з однієї IP-адреси. */
export const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  skipSuccessfulRequests: true,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Забагато невдалих спроб входу. Спробуйте через 15 хвилин' }
});

export const registerLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Забагато реєстрацій. Спробуйте пізніше' }
});
