import React, { useEffect, useMemo, useState } from 'react';
import { AlertCircle, Clock, Eye, X, XCircle } from 'lucide-react';
import { toast } from 'sonner';
import api from '../api/axios';
import { LicensePlate } from '../components/LicensePlate';
import { PaymentLabel, StatusBadge } from '../components/StatusBadge';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardHeader } from '../components/ui/card';
import { formatDateTime, formatMoney, getApiErrorMessage, PAYMENT_METHOD_LABELS } from '../lib/format';

type Order = {
  id: number;
  startTime: string;
  status: 'planned' | 'in_progress' | 'ready_for_delivery' | 'completed' | 'canceled';
  totalAmount: string | number;
  paymentStatus: 'paid' | 'partially_paid' | 'unpaid';
  vehicle: {
    make: string;
    model: string;
    licensePlate: string;
  };
  box: {
    boxNumber: string;
  };
  notes?: string | null;
  payments: Array<{
    id: number;
    amount: string | number;
    paymentDate: string;
    paymentMethod: 'cash' | 'card' | 'transfer';
    status: 'pending' | 'completed';
  }>;
  orderServices: Array<{
    service: {
      name: string;
      durationMinutes?: number;
      standardPrice: string | number;
    };
    actualCost?: string | number | null;
  }>;
  orderParts: Array<{
    quantity: number;
    unitPrice: string | number;
    part: {
      name: string;
    };
  }>;
};

export const MyOrders: React.FC = () => {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<'all' | Order['status']>('all');
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);

  useEffect(() => {
    const fetchOrders = async () => {
      try {
        const response = await api.get('/orders/my');
        setOrders(response.data);
      } catch {
        toast.error('Не вдалося завантажити замовлення');
      } finally {
        setLoading(false);
      }
    };

    fetchOrders();
  }, []);

  const filteredOrders = useMemo(() => {
    const sorted = [...orders].sort((left, right) => right.startTime.localeCompare(left.startTime));
    return statusFilter === 'all' ? sorted : sorted.filter((order) => order.status === statusFilter);
  }, [orders, statusFilter]);

  const stats = useMemo(() => {
    let active = 0;
    let completed = 0;
    let canceled = 0;
    let unpaidTotal = 0;

    for (const order of orders) {
      if (order.status === 'completed') completed += 1;
      if (order.status === 'canceled') canceled += 1;
      if (order.status === 'planned' || order.status === 'in_progress' || order.status === 'ready_for_delivery') {
        active += 1;
      }

      if (order.paymentStatus !== 'paid' && order.status !== 'canceled') {
        const paid = order.payments
          .filter((payment) => payment.status === 'completed')
          .reduce((sum, payment) => sum + Number(payment.amount), 0);
        unpaidTotal += Math.max(0, Number(order.totalAmount) - paid);
      }
    }

    return {
      total: orders.length,
      active,
      completed,
      canceled,
      unpaidTotal
    };
  }, [orders]);

  const cancelOrder = async (orderId: number) => {
    if (!confirm('Скасувати цей запис?')) return;

    try {
      await api.post(`/orders/${orderId}/cancel`);
      toast.success('Замовлення скасовано');
      setOrders((current) =>
        current.map((order) => (order.id === orderId ? { ...order, status: 'canceled' } : order))
      );
      if (selectedOrder?.id === orderId) {
        setSelectedOrder((current) => (current ? { ...current, status: 'canceled' } : current));
      }
    } catch (error) {
      toast.error(getApiErrorMessage(error, 'Не вдалося скасувати замовлення'));
    }
  };

  if (loading) {
    return <div className="p-8 text-center text-lg">Завантаження замовлень...</div>;
  }

  return (
    <div className="container mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
      <div className="mb-6">
        <h1 className="text-2xl sm:text-3xl font-bold text-gray-900">Мої замовлення</h1>
        <p className="text-sm sm:text-base text-gray-600 mt-1">Стан ремонту й історія візитів. Оплата приймається в сервісі.</p>

        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3">
          <div className="rounded-lg border border-gray-200 bg-white p-3">
            <p className="text-sm text-gray-600">Усього</p>
            <p className="mt-1 text-xl font-bold text-gray-900">{stats.total}</p>
          </div>
          <div className="rounded-lg border border-gray-200 bg-white p-3">
            <p className="text-sm text-gray-600">Активні</p>
            <p className="mt-1 text-xl font-bold text-amber-700">{stats.active}</p>
          </div>
          <div className="rounded-lg border border-gray-200 bg-white p-3">
            <p className="text-sm text-gray-600">Завершені</p>
            <p className="mt-1 text-xl font-bold text-emerald-700">{stats.completed}</p>
          </div>
          <div className="rounded-lg border border-gray-200 bg-white p-3">
            <p className="text-sm text-gray-600">До сплати</p>
            <p className="mt-1 text-xl font-bold text-red-700">{formatMoney(stats.unpaidTotal)}</p>
          </div>
        </div>
      </div>

      <div className="mb-6 flex gap-2 overflow-x-auto pb-1">
        {(['all', 'planned', 'in_progress', 'ready_for_delivery', 'completed', 'canceled'] as const).map((status) => (
          <Button
            key={status}
            size="sm"
            variant={statusFilter === status ? 'default' : 'outline'}
            onClick={() => setStatusFilter(status)}
            className="shrink-0 rounded-full"
          >
            {status === 'all'
              ? 'Усі'
              : status === 'planned'
              ? 'Заплановані'
              : status === 'in_progress'
              ? 'В роботі'
              : status === 'ready_for_delivery'
              ? 'Готові'
              : status === 'completed'
              ? 'Виконані'
              : 'Скасовані'}
          </Button>
        ))}
      </div>

      {filteredOrders.length === 0 ? (
        <Card>
          <CardContent className="p-12 text-center">
            <AlertCircle className="mx-auto mb-4 h-12 w-12 text-gray-400" />
            <p className="text-xl text-gray-500">У вас ще немає замовлень</p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4 sm:space-y-6">
          {filteredOrders.map((order) => (
            <Card key={order.id} className="">
              <CardHeader className="pb-4">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div className="flex items-center gap-3 sm:gap-4">
                    <div>
                      <p className="text-base sm:text-lg font-semibold">
                        {order.vehicle.make} {order.vehicle.model}
                      </p>
                      <LicensePlate value={order.vehicle.licensePlate} />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 sm:justify-end">
                    <StatusBadge status={order.status} />
                    <PaymentLabel status={order.paymentStatus} />
                    <span className="text-xs text-gray-500 inline-flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5" />
                      {formatDateTime(order.startTime)}
                    </span>
                  </div>
                </div>
              </CardHeader>

              <CardContent>
                <div className="grid gap-4 lg:grid-cols-2">
                  <div>
                    <p className="text-sm text-gray-500 mb-2">Послуги</p>
                    <div className="flex flex-wrap gap-2">
                      {order.orderServices.map((line, index) => (
                        <span key={index} className="rounded-full bg-gray-100 px-3 py-1 text-xs">
                          {line.service.name}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="rounded-lg bg-gray-50 p-4">
                    <p className="text-sm text-gray-600">Сума замовлення</p>
                    <p className="text-2xl font-bold text-gray-900 mt-1">{formatMoney(order.totalAmount)}</p>
                    <p className="text-xs text-gray-500 mt-1">Бокс: {order.box?.boxNumber ?? 'Не призначено'}</p>
                  </div>
                </div>

                <div className="mt-5 flex flex-wrap gap-2 border-t pt-5">
                  <Button variant="outline" onClick={() => setSelectedOrder(order)}>
                    <Eye className="mr-2 h-4 w-4" />
                    Деталі
                  </Button>
                  {order.status === 'planned' && (
                    <Button
                      variant="outline"
                      onClick={() => cancelOrder(order.id)}
                      className="border-orange-600 text-orange-600"
                    >
                      <XCircle className="mr-2 h-4 w-4" />
                      Скасувати
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {selectedOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-4xl rounded-xl bg-white shadow-xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b p-5 sm:p-6">
              <div>
                <h2 className="text-xl sm:text-2xl font-bold text-gray-900">Замовлення #{selectedOrder.id}</h2>
                <p className="text-sm text-gray-500">
                  {selectedOrder.vehicle.make} {selectedOrder.vehicle.model} • {selectedOrder.vehicle.licensePlate}
                </p>
              </div>
              <button onClick={() => setSelectedOrder(null)} className="rounded-lg p-2 hover:bg-gray-100">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid gap-6 p-5 sm:p-6 lg:grid-cols-2">
              <div className="space-y-4">
                <div className="rounded-lg bg-gray-50 p-4">
                  <p className="text-sm text-gray-600">Дата та час</p>
                  <p className="font-medium">{formatDateTime(selectedOrder.startTime)}</p>
                </div>
                <div className="rounded-lg bg-gray-50 p-4">
                  <p className="text-sm text-gray-600">Бокс</p>
                  <p className="font-medium">{selectedOrder.box?.boxNumber ?? 'Не призначено'}</p>
                </div>
                <div className="rounded-lg bg-gray-50 p-4">
                  <p className="text-sm text-gray-600">Статус</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <StatusBadge status={selectedOrder.status} />
                    <PaymentLabel status={selectedOrder.paymentStatus} />
                  </div>
                </div>
                {selectedOrder.notes ? (
                  <div className="rounded-lg bg-gray-50 p-4">
                    <p className="text-sm text-gray-600">Примітки</p>
                    <p className="text-sm text-gray-700 mt-1">{selectedOrder.notes}</p>
                  </div>
                ) : null}
              </div>

              <div className="space-y-4">
                <div>
                  <h3 className="font-semibold">Послуги</h3>
                  <div className="mt-2 space-y-2">
                    {selectedOrder.orderServices.map((line, index) => (
                      <div
                        key={index}
                        className="flex items-center justify-between rounded-lg bg-gray-50 px-3 py-2 text-sm"
                      >
                        <span>{line.service.name}</span>
                        <span>{formatMoney(line.actualCost ?? line.service.standardPrice)}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div>
                  <h3 className="font-semibold">Деталі</h3>
                  <div className="mt-2 space-y-2">
                    {selectedOrder.orderParts.length ? (
                      selectedOrder.orderParts.map((part, index) => (
                        <div
                          key={index}
                          className="flex items-center justify-between rounded-lg bg-gray-50 px-3 py-2 text-sm"
                        >
                          <span>
                            {part.part.name} × {part.quantity}
                          </span>
                          <span>{formatMoney(Number(part.unitPrice) * part.quantity)}</span>
                        </div>
                      ))
                    ) : (
                      <p className="text-sm text-gray-500">Деталі ще не додані</p>
                    )}
                  </div>
                </div>

                <div>
                  <h3 className="font-semibold">Платежі</h3>
                  <div className="mt-2 space-y-2">
                    {selectedOrder.payments.length ? (
                      selectedOrder.payments.map((payment) => (
                        <div key={payment.id} className="rounded-lg bg-gray-50 px-3 py-2 text-sm">
                          {PAYMENT_METHOD_LABELS[payment.paymentMethod]}, {formatMoney(payment.amount)}
                        </div>
                      ))
                    ) : (
                      <p className="text-sm text-gray-500">Платежів ще немає</p>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
