import { type BoxStatus } from '@prisma/client';
import { prisma } from '../../config/db';
import { BOX_BLOCKING_ORDER_STATUSES, peakOccupancy } from '../../utils/box-availability';

const BOX_STATUSES = ['free', 'busy', 'maintenance'] as const;

const isBoxStatus = (value: string | undefined): value is BoxStatus =>
  BOX_STATUSES.includes(value as (typeof BOX_STATUSES)[number]);

export class BoxService {

  async create(data: any) {
    return prisma.box.create({
      data
    });
  }

  async getAll(filters?: { status?: string; search?: string }) {
    const status = filters?.status;
    return prisma.box.findMany({
      where: {
        ...(isBoxStatus(status) ? { status } : {}),
        ...(filters?.search
          ? { boxNumber: { contains: filters.search, mode: 'insensitive' } }
          : {})
      },
      orderBy: { id: 'asc' }
    });
  }

  async getById(id: number) {
    return prisma.box.findUnique({
      where: { id }
    });
  }

  async update(id: number, data: any) {
    return prisma.box.update({
      where: { id },
      data
    });
  }

  async delete(id: number) {
    return prisma.box.delete({
      where: { id }
    });
  }

  async getAvailableBoxes(filters?: {
    search?: string;
    startTime?: Date;
    durationMinutes?: number;
    excludeOrderId?: number;
  }) {
    const boxes = await prisma.box.findMany({
      where: {
        ...(filters?.search
          ? { boxNumber: { contains: filters.search, mode: 'insensitive' } }
          : {})
      },
      orderBy: { id: 'asc' }
    });

    const startTime = filters?.startTime;

    if (!startTime || Number.isNaN(startTime.getTime())) {
      return boxes.map((box) => ({
        ...box,
        isAvailable: box.status !== 'maintenance'
      }));
    }

    const durationMinutes = Math.max(1, filters?.durationMinutes ?? 60);
    const requestedEnd = new Date(startTime.getTime() + durationMinutes * 60_000);
    const orders = await prisma.order.findMany({
      where: {
        boxId: { in: boxes.map((box) => box.id) },
        status: { in: BOX_BLOCKING_ORDER_STATUSES },
        startTime: { lt: requestedEnd },
        ...(typeof filters?.excludeOrderId === 'number'
          ? { id: { not: filters.excludeOrderId } }
          : {})
      },
      select: { boxId: true, startTime: true, totalDurationMinutes: true }
    });

    return boxes
      .map((box) => {
        const occupied = peakOccupancy(
          orders.filter((order) => order.boxId === box.id),
          startTime,
          durationMinutes
        );

        return {
          box: {
            ...box,
            isAvailable: box.status !== 'maintenance' && occupied < box.capacity
          },
          load: occupied / box.capacity
        };
      })
      .sort(
        (left, right) =>
          Number(right.box.isAvailable) - Number(left.box.isAvailable) ||
          left.load - right.load ||
          right.box.capacity - left.box.capacity ||
          left.box.id - right.box.id
      )
      .map(({ box }) => box);
  }
}
