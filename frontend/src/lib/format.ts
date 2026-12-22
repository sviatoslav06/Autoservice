// Час завжди показуємо в поясі СТО, навіть якщо телефон клієнта за кордоном.
// «Europe/Kiev» — стара назва того самого поясу: її знають і старі браузери.
export const SHOP_TIME_ZONE = import.meta.env.VITE_SHOP_TIMEZONE || 'Europe/Kiev';

export type OrderStatus = 'planned' | 'in_progress' | 'ready_for_delivery' | 'completed' | 'canceled';
export type PaymentStatus = 'paid' | 'partially_paid' | 'unpaid';
export type PaymentMethod = 'cash' | 'card' | 'transfer';
export type UserRole = 'Client' | 'Manager' | 'Mechanic' | 'Accountant' | 'Admin';

export const ROLE_LABELS: Record<UserRole, string> = {
  Client: 'Клієнт',
  Manager: 'Менеджер',
  Mechanic: 'Механік',
  Accountant: 'Бухгалтер',
  Admin: 'Адміністратор'
};

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  cash: 'Готівка',
  card: 'Картка',
  transfer: 'Переказ'
};

export function formatMoney(value: string | number | null | undefined) {
  const amount = Number(value || 0);
  return `${amount.toLocaleString('uk-UA', {
    minimumFractionDigits: Number.isInteger(amount) ? 0 : 2,
    maximumFractionDigits: 2
  })} ₴`;
}

const format = (value: string | Date, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('uk-UA', { timeZone: SHOP_TIME_ZONE, ...options }).format(new Date(value));

export const formatDateTime = (value: string | Date) =>
  format(value, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

export const formatTime = (value: string | Date) =>
  format(value, { hour: '2-digit', minute: '2-digit' });

export const formatDate = (value: string | Date) =>
  format(value, { day: '2-digit', month: '2-digit', year: 'numeric' });

/** Дата в поясі СТО у вигляді 2026-12-22: для полів вводу й порівняння днів. */
export const toDateKey = (value: string | Date) =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: SHOP_TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit'
  }).format(new Date(value));

export const toTimeKey = (value: string | Date) =>
  new Intl.DateTimeFormat('en-GB', {
    timeZone: SHOP_TIME_ZONE, hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
  }).format(new Date(value));

/** Полудень за UTC лишається тим самим днем в Україні, тож дні не «стрибають». */
export function addDays(dateKey: string, days: number) {
  const date = new Date(`${dateKey}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date;
}

export function formatDayHeading(dateKey: string) {
  const today = toDateKey(new Date());
  const label = format(addDays(dateKey, 0), { weekday: 'long', day: 'numeric', month: 'long' });

  if (dateKey === today) return `Сьогодні, ${label}`;
  if (dateKey === toDateKey(addDays(today, 1))) return `Завтра, ${label}`;
  if (dateKey === toDateKey(addDays(today, -1))) return `Вчора, ${label}`;
  return label.charAt(0).toUpperCase() + label.slice(1);
}

export function getApiErrorMessage(error: unknown, fallback: string) {
  const message = (error as { response?: { data?: { message?: string } } })?.response?.data?.message;
  return message || fallback;
}
