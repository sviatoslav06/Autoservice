import { Request, Response, NextFunction } from 'express';
import { Prisma } from '@prisma/client';
import { HttpError } from '../utils/http-error';

const UNIQUE_FIELD_MESSAGES: Array<[string, string]> = [
  ['email', 'Цей email уже використовується'],
  ['phone', 'Цей номер телефону вже використовується'],
  ['vin', 'Авто з таким VIN уже є в системі'],
  ['licensePlate', 'Авто з таким номерним знаком уже є в системі'],
  ['article', 'Деталь із таким артикулом уже є'],
  ['boxNumber', 'Бокс із таким номером уже є']
];

function resolveError(err: any): { status: number; message: string } {
  if (err instanceof HttpError) {
    return { status: err.status, message: err.message };
  }

  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === 'P2002') {
      const details = JSON.stringify(err.meta ?? {});
      const known = UNIQUE_FIELD_MESSAGES.find(([field]) => details.includes(field));
      return { status: 409, message: known?.[1] ?? 'Такий запис уже існує' };
    }
    if (err.code === 'P2003') {
      return { status: 409, message: 'Запис використовується в інших даних, тому його не можна видалити' };
    }
    if (err.code === 'P2025') {
      return { status: 404, message: 'Запис не знайдено' };
    }
    if (err.code === 'P2034') {
      return { status: 409, message: 'Дані щойно змінив хтось інший. Спробуйте ще раз' };
    }
  }

  // Останній рубіж складу: обмеження в базі не дає залишку стати відʼємним.
  if (String(err?.message).includes('Part_stockQuantity_non_negative')) {
    return { status: 409, message: 'Недостатньо деталей на складі' };
  }

  // Помилки самого Express, наприклад зіпсований JSON.
  if (typeof err?.status === 'number' && err.status >= 400 && err.status < 500) {
    return { status: err.status, message: 'Некоректний запит' };
  }

  return { status: 500, message: 'Внутрішня помилка сервера' };
}

export const errorMiddleware = (
  err: any,
  _req: Request,
  res: Response,
  _next: NextFunction
) => {
  const { status, message } = resolveError(err);

  if (status >= 500) console.error(err);

  res.status(status).json({ message });
};
