import { z } from 'zod';

const nameSchema = z
  .string()
  .trim()
  .min(2, 'Імʼя має містити щонайменше 2 символи')
  .max(50, 'Імʼя має бути не довшим за 50 символів');
const newPasswordSchema = z
  .string()
  .min(8, 'Пароль має містити щонайменше 8 символів')
  .max(72, 'Пароль має бути не довшим за 72 символи');

export const registerSchema = z.object({
  username: nameSchema,
  email: z.string().email('Некоректний email').max(255),
  password: newPasswordSchema,
  phone: z.string().trim().max(32).optional(),
});

export const loginSchema = z.object({
  email: z.string().email('Некоректний email').max(255),
  password: z.string().min(1, 'Введіть пароль'),
});

export const updateProfileSchema = z.object({
  username: nameSchema.optional(),
  phone: z.string().max(32).optional(),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Введіть поточний пароль'),
  newPassword: newPasswordSchema,
});
