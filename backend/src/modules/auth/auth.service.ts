import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { prisma } from '../../config/db';
import { RegisterDto, LoginDto, AuthResponse } from './auth.types';
import { config } from '../../config/env';
import { HttpError } from '../../utils/http-error';

export class AuthService {
  private generateToken(payload: object): string {
    return jwt.sign(
      payload,
      config.jwtSecret,
      { expiresIn: config.jwtExpiresIn } as jwt.SignOptions
    );
  }

  async register(data: RegisterDto): Promise<AuthResponse> {
    const existingUser = await prisma.user.findUnique({
      where: { email: data.email }
    });

    if (existingUser) {
      throw new HttpError(409, 'Цей email уже використовується');
    }

    const passwordHash = await bcrypt.hash(data.password, 12);

    const user = await prisma.user.create({
      data: {
        username: data.username,
        email: data.email,
        passwordHash,
        phone: data.phone || undefined,
        role: 'Client',
        client: { create: {} }
      },
    });

    const token = this.generateToken({
      id: user.id,
      email: user.email,
      role: user.role,
    });

    return {
      token,
      user: {
        id: user.id,
        username: user.username,
        email: user.email,
        role: user.role,
      },
    };
  }


  async login(data: LoginDto): Promise<AuthResponse> {
    const user = await prisma.user.findUnique({
      where: { email: data.email },
      omit: { passwordHash: false }
    });
    if (!user) throw new HttpError(401, 'Невірний email або пароль');

    const isValid = await bcrypt.compare(data.password, user.passwordHash);
    if (!isValid) throw new HttpError(401, 'Невірний email або пароль');

    const token = this.generateToken({
      id: user.id,
      email: user.email,
      role: user.role,
    });

    return {
      token,
      user: {
        id: user.id,
        username: user.username,
        email: user.email,
        role: user.role,
      },
    };
  }

  async getCurrentUser(userId: number) {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        username: true,
        email: true,
        phone: true,
        role: true,
      },
    });

    if (!user) {
      throw new HttpError(404, 'Користувача не знайдено');
    }

    return user;
  }

  private async ensureUniqueProfileFields(
    email: string,
    phone: string | undefined,
    excludeUserId: number
  ) {
    const [emailOwner, phoneOwner] = await Promise.all([
      prisma.user.findUnique({ where: { email } }),
      phone ? prisma.user.findUnique({ where: { phone } }) : Promise.resolve(null)
    ]);

    if (emailOwner && emailOwner.id !== excludeUserId) {
      throw new HttpError(409, 'Цей email уже використовується');
    }

    if (phoneOwner && phoneOwner.id !== excludeUserId) {
      throw new HttpError(409, 'Цей номер телефону вже використовується');
    }
  }

  async updateCurrentUser(
    userId: number,
    data: Partial<{ username: string; phone?: string }>
  ) {
    const existingUser = await prisma.user.findUnique({
      where: { id: userId }
    });

    if (!existingUser) {
      throw new HttpError(404, 'Користувача не знайдено');
    }

    const nextPhone = data.phone ?? existingUser.phone ?? undefined;

    await this.ensureUniqueProfileFields(existingUser.email, nextPhone, userId);

    await prisma.user.update({
      where: { id: userId },
      data: {
        username: data.username,
        phone: data.phone
      }
    });

    return this.getCurrentUser(userId);
  }

  async changePassword(userId: number, currentPassword: string, newPassword: string) {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { passwordHash: true }
    });

    if (!user) {
      throw new HttpError(404, 'Користувача не знайдено');
    }

    if (!(await bcrypt.compare(currentPassword, user.passwordHash))) {
      throw new HttpError(400, 'Поточний пароль неправильний');
    }

    await prisma.user.update({
      where: { id: userId },
      data: { passwordHash: await bcrypt.hash(newPassword, 12) }
    });
  }
}
