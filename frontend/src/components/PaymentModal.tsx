import React, { useState } from 'react';
import { X } from 'lucide-react';
import { toast } from 'sonner';
import api from '../api/axios';
import { Button } from './ui/button';
import { formatMoney, getApiErrorMessage, PAYMENT_METHOD_LABELS, type PaymentMethod } from '../lib/format';

type Props = {
  orderId: number;
  outstanding: number;
  onClose: () => void;
  onPaid: () => void;
};

export const PaymentModal: React.FC<Props> = ({ orderId, outstanding, onClose, onPaid }) => {
  const [amount, setAmount] = useState(String(outstanding));
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [saving, setSaving] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);

    try {
      await api.post(`/payments/orders/${orderId}/pay`, { amount: Number(amount), paymentMethod });
      toast.success('Оплату прийнято');
      onPaid();
    } catch (error) {
      toast.error(getApiErrorMessage(error, 'Не вдалося прийняти оплату'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4">
      <form onSubmit={submit} className="w-full max-w-md rounded-xl bg-white shadow-xl">
        <div className="flex items-center justify-between border-b p-5">
          <h2 className="text-xl font-bold text-gray-900">Оплата замовлення №{orderId}</h2>
          <button type="button" onClick={onClose} aria-label="Закрити" className="rounded-lg p-2 hover:bg-gray-100">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="space-y-4 p-5">
          <p className="text-gray-600">Залишок до сплати: {formatMoney(outstanding)}</p>
          <label className="block space-y-1">
            <span className="text-sm font-medium text-gray-700">Сума, ₴</span>
            <input
              type="number"
              min="0.01"
              step="0.01"
              max={outstanding}
              required
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
              className="w-full rounded-lg border border-gray-300 px-4 py-2.5"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-sm font-medium text-gray-700">Спосіб оплати</span>
            <select
              value={paymentMethod}
              onChange={(event) => setPaymentMethod(event.target.value as PaymentMethod)}
              className="w-full rounded-lg border border-gray-300 px-4 py-2.5"
            >
              {Object.entries(PAYMENT_METHOD_LABELS).map(([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
          </label>
          <div className="flex justify-end gap-3 pt-2">
            <Button type="button" variant="outline" onClick={onClose}>Назад</Button>
            <Button type="submit" disabled={saving}>{saving ? 'Збереження...' : 'Прийняти оплату'}</Button>
          </div>
        </div>
      </form>
    </div>
  );
};
