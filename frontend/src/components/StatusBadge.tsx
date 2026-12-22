import React from 'react';
import type { OrderStatus, PaymentStatus } from '../lib/format';

export const ORDER_STATUS: Record<OrderStatus, { label: string; className: string; bar: string }> = {
  planned: { label: 'Заплановано', className: 'bg-slate-100 text-slate-700', bar: 'bg-slate-300' },
  in_progress: { label: 'В роботі', className: 'bg-amber-100 text-amber-900', bar: 'bg-amber-400' },
  ready_for_delivery: { label: 'Готово до видачі', className: 'bg-blue-100 text-blue-800', bar: 'bg-blue-600' },
  completed: { label: 'Завершено', className: 'bg-emerald-100 text-emerald-800', bar: 'bg-emerald-500' },
  canceled: { label: 'Скасовано', className: 'bg-gray-100 text-gray-500', bar: 'bg-gray-200' }
};

const PAYMENT_STATUS: Record<PaymentStatus, { label: string; className: string }> = {
  paid: { label: 'Оплачено', className: 'text-emerald-700' },
  partially_paid: { label: 'Оплачено частково', className: 'text-amber-800' },
  unpaid: { label: 'Не оплачено', className: 'text-red-700' }
};

export const StatusBadge: React.FC<{ status: OrderStatus }> = ({ status }) => (
  <span
    className={`inline-flex w-fit shrink-0 items-center rounded-md px-2 py-1 text-xs font-medium ${ORDER_STATUS[status].className}`}
  >
    {ORDER_STATUS[status].label}
  </span>
);

export const PaymentLabel: React.FC<{ status: PaymentStatus }> = ({ status }) => (
  <span className={`text-sm font-medium ${PAYMENT_STATUS[status].className}`}>
    {PAYMENT_STATUS[status].label}
  </span>
);
