import { type OrderStatus } from '@prisma/client';

/** Завершене чи скасоване замовлення бокс уже звільнило. */
export const BOX_BLOCKING_ORDER_STATUSES: OrderStatus[] = [
  'planned',
  'in_progress',
  'ready_for_delivery'
];

type Slot = { startTime: Date; totalDurationMinutes: number | null };

const MINUTE = 60_000;
const endOf = (slot: Slot) =>
  slot.startTime.getTime() + (slot.totalDurationMinutes ?? 60) * MINUTE;

/** Найбільша кількість авто, що одночасно стоять у боксі протягом проміжку. */
export function peakOccupancy(slots: Slot[], startTime: Date, durationMinutes: number) {
  const from = startTime.getTime();
  const to = from + durationMinutes * MINUTE;
  const overlapping = slots.filter(
    (slot) => slot.startTime.getTime() < to && endOf(slot) > from
  );

  // Пік завжди припадає на початок проміжку або на початок одного зі слотів.
  const moments = [from, ...overlapping.map((slot) => Math.max(from, slot.startTime.getTime()))];

  return Math.max(
    ...moments.map(
      (moment) =>
        overlapping.filter(
          (slot) => slot.startTime.getTime() <= moment && endOf(slot) > moment
        ).length
    )
  );
}
