import { z } from 'zod';

// Авто наступного модельного року продають уже цього року.
const isRealYear = (year: number) => year >= 1980 && year <= new Date().getFullYear() + 1;
const yearSchema = z.number().int().refine(isRealYear, 'Перевірте рік випуску');

export const createVehicleSchema = z.object({
  clientId: z.number().int().positive().optional(),
  make: z.string().min(2, 'Вкажіть марку').max(100),
  model: z.string().min(1, 'Вкажіть модель').max(100),
  year: yearSchema,
  vin: z.string().min(5).max(32),
  licensePlate: z.string().min(3).max(32),
  kilometrage: z.number().int().min(0).optional(),
});

export const updateVehicleSchema = z.object({
  make: z.string().min(2).max(100).optional(),
  model: z.string().max(100).optional(),
  year: yearSchema.optional(),
  vin: z.string().min(5).max(32).optional(),
  licensePlate: z.string().min(3).max(32).optional(),
  kilometrage: z.number().int().min(0).optional(),
});
