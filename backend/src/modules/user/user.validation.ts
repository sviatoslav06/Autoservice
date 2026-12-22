import { z } from 'zod';

const USER_ROLES = ['Client', 'Manager', 'Mechanic', 'Accountant', 'Admin'] as const;

const nameSchema = z
  .string()
  .trim()
  .min(2, 'Імʼя має містити щонайменше 2 символи')
  .max(50, 'Імʼя має бути не довшим за 50 символів');
const passwordSchema = z
  .string()
  .min(8, 'Пароль має містити щонайменше 8 символів')
  .max(72, 'Пароль має бути не довшим за 72 символи');
const emailSchema = z.string().trim().email('Некоректний email').max(255);
const phoneSchema = z.string().trim().max(32);

export const createUserSchema = z.object({
  username: nameSchema,
  email: emailSchema,
  password: passwordSchema,
  phone: phoneSchema.optional(),
  role: z.enum(USER_ROLES),
  hourlyRate: z.number().min(0, 'Ставка не може бути відʼємною').optional()
});

export const updateUserSchema = createUserSchema.partial();

export const createClientSchema = z.object({
  username: nameSchema,
  phone: phoneSchema.optional(),
  email: emailSchema.optional()
});
