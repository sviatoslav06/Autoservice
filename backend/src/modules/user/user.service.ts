import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { Prisma } from '@prisma/client';
import { prisma } from '../../config/db';
import { CreateClientByManagerDto, CreateUserDto } from './user.dto';
import { HttpError } from '../../utils/http-error';

const WORKER_ROLES = new Set(['Mechanic', 'Manager']);

export class UserService {
  private createGeneratedClientEmail(phone?: string) {
    const normalizedPhone = phone?.replace(/\D/g, '') || Date.now().toString();
    return `client-${normalizedPhone}-${crypto.randomInt(1000, 9999)}@autoservice.local`;
  }

  private async ensureUniqueUserFields(
    email: string,
    phone: string | undefined,
    excludeUserId?: number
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

  private async syncRoleProfile(
    tx: Prisma.TransactionClient,
    userId: number,
    role: string,
    hourlyRate?: number
  ) {
    const [client, worker] = await Promise.all([
      tx.client.findUnique({ where: { userId } }),
      tx.worker.findUnique({ where: { userId } })
    ]);

    if (role === 'Client') {
      if (!client) {
        await tx.client.create({ data: { userId } });
      }

      if (worker) {
        const assignmentsCount = await tx.orderService.count({
          where: { workerId: worker.id }
        });

        if (assignmentsCount > 0) {
          throw new HttpError(409, 'Не можна зробити клієнтом працівника, за яким закріплені роботи');
        }

        await tx.worker.delete({ where: { userId } });
      }

      return;
    }

    if (client) {
      const [vehiclesCount, ordersCount] = await Promise.all([
        tx.vehicle.count({ where: { clientId: client.id } }),
        tx.order.count({ where: { clientId: client.id } })
      ]);

      if (vehiclesCount > 0 || ordersCount > 0) {
        throw new HttpError(409, 'Не можна змінити роль клієнта, у якого є авто або замовлення');
      }

      await tx.client.delete({ where: { userId } });
    }

    if (WORKER_ROLES.has(role)) {
      const workerHourlyRate = new Prisma.Decimal(hourlyRate ?? 0);

      if (worker) {
        await tx.worker.update({
          where: { userId },
          data: { position: role, hourlyRate: workerHourlyRate }
        });
      } else {
        await tx.worker.create({
          data: {
            userId,
            position: role,
            hourlyRate: workerHourlyRate
          }
        });
      }
      return;
    }

    if (worker) {
      const assignmentsCount = await tx.orderService.count({
        where: { workerId: worker.id }
      });

      if (assignmentsCount > 0) {
        throw new HttpError(409, 'Не можна змінити роль працівника, за яким закріплені роботи');
      }

      await tx.worker.delete({ where: { userId } });
    }
  }

  async createUser(data: CreateUserDto) {
    await this.ensureUniqueUserFields(data.email, data.phone);

    const passwordHash = await bcrypt.hash(data.password, 12);

    return prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          username: data.username,
          email: data.email,
          passwordHash,
          phone: data.phone,
          role: data.role
        }
      });

      await this.syncRoleProfile(tx, user.id, data.role, data.hourlyRate);
      return user;
    });
  }

  async getUsers() {
    return prisma.user.findMany({
      include: {
        client: true,
        worker: true
      },
      orderBy: { createdAt: 'desc' }
    });
  }

  async getUserById(id: number) {
    return prisma.user.findUnique({
      where: { id },
      include: {
        client: true,
        worker: true
      }
    });
  }

  async updateUser(id: number, data: Partial<CreateUserDto>) {
    const existingUser = await prisma.user.findUnique({
      where: { id }
    });

    if (!existingUser) {
      throw new HttpError(404, 'Користувача не знайдено');
    }

    const nextEmail = data.email ?? existingUser.email;
    const nextPhone = data.phone ?? existingUser.phone ?? undefined;
    await this.ensureUniqueUserFields(nextEmail, nextPhone, id);
    const passwordHash = data.password ? await bcrypt.hash(data.password, 12) : undefined;

    return prisma.$transaction(async (tx) => {
      const user = await tx.user.update({
        where: { id },
        data: {
          username: data.username,
          email: data.email,
          phone: data.phone,
          role: data.role,
          passwordHash
        }
      });

      if (data.role && data.role !== existingUser.role) {
        await this.syncRoleProfile(tx, id, data.role, data.hourlyRate);
      } else if (data.role && WORKER_ROLES.has(data.role) && typeof data.hourlyRate === 'number') {
        await tx.worker.updateMany({
          where: { userId: id },
          data: { hourlyRate: new Prisma.Decimal(data.hourlyRate) }
        });
      }

      return tx.user.findUnique({
        where: { id },
        include: {
          client: true,
          worker: true
        }
      });
    });
  }

  async deleteUser(id: number) {
    const user = await prisma.user.findUnique({
      where: { id },
      include: {
        client: true,
        worker: true
      }
    });

    if (!user) {
      throw new HttpError(404, 'Користувача не знайдено');
    }

    if (user.client) {
      const [vehiclesCount, ordersCount] = await Promise.all([
        prisma.vehicle.count({ where: { clientId: user.client.id } }),
        prisma.order.count({ where: { clientId: user.client.id } })
      ]);

      if (vehiclesCount > 0 || ordersCount > 0) {
        throw new HttpError(409, 'Не можна видалити клієнта, у якого є авто або замовлення');
      }
    }

    if (user.worker) {
      const assignmentsCount = await prisma.orderService.count({
        where: { workerId: user.worker.id }
      });

      if (assignmentsCount > 0) {
        throw new HttpError(409, 'Не можна видалити працівника, за яким закріплені роботи');
      }
    }

    await prisma.user.delete({
      where: { id }
    });

    return { message: 'User deleted' };
  }

  async createClientByManager(data: CreateClientByManagerDto) {
    const email = data.email ?? this.createGeneratedClientEmail(data.phone);
    await this.ensureUniqueUserFields(email, data.phone);

    const temporaryPassword = crypto.randomBytes(8).toString('hex');
    const passwordHash = await bcrypt.hash(temporaryPassword, 12);

    return prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          username: data.username.trim(),
          email,
          passwordHash,
          phone: data.phone,
          role: 'Client'
        }
      });

      const client = await tx.client.create({
        data: { userId: user.id }
      });

      return {
        id: user.id,
        clientId: client.id,
        username: user.username,
        email: user.email,
        phone: user.phone,
        role: user.role,
        temporaryPassword
      };
    });
  }

  async getClients(phone?: string) {
    return prisma.user.findMany({
      where: {
        role: 'Client',
        ...(phone ? { phone } : {})
      },
      include: {
        client: {
          include: {
            vehicles: true,
            orders: {
              select: {
                id: true,
                status: true,
                orderDate: true,
                totalAmount: true
              }
            }
          }
        }
      },
      orderBy: { createdAt: 'desc' }
    });
  }

  async getClientById(id: number) {
    const user = await prisma.user.findFirst({
      where: {
        id,
        role: 'Client'
      },
      include: {
        client: {
          include: {
            vehicles: true,
            orders: {
              include: {
                vehicle: true,
                box: true,
                payments: true
              },
              orderBy: { createdAt: 'desc' }
            }
          }
        }
      }
    });

    if (!user) {
      throw new HttpError(404, 'Клієнта не знайдено');
    }

    return user;
  }
}
