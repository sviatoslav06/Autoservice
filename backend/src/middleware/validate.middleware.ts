import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';

z.config(z.locales.uk());

export const validate = (schema: z.ZodType) => {
  return (req: Request, res: Response, next: NextFunction) => {
    const result = schema.safeParse(req.body);

    if (!result.success) {
      return res.status(400).json({
        message: result.error.issues[0]?.message ?? 'Некоректні дані'
      });
    }

    // Далі йдуть лише поля зі схеми: зайве з тіла запиту до бази не потрапить.
    req.body = result.data;
    next();
  };
};
