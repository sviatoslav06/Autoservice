import React, { useEffect, useMemo, useState } from 'react';
import { CalendarDays, ChevronRight, Edit2, Plus, Printer, Search, Trash2, Wallet, X } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import api from '../api/axios';
import { LicensePlate } from '../components/LicensePlate';
import { PaymentModal } from '../components/PaymentModal';
import { ORDER_STATUS, PaymentLabel, StatusBadge } from '../components/StatusBadge';
import { Button } from '../components/ui/button';
import {
  formatDateTime,
  formatDayHeading,
  formatMoney,
  formatTime,
  getApiErrorMessage,
  toDateKey,
  toTimeKey,
  type OrderStatus,
  type PaymentStatus
} from '../lib/format';

type Order = {
  id: number;
  startTime: string;
  orderDate: string;
  status: OrderStatus;
  totalAmount: string | number;
  totalDurationMinutes?: number | null;
  notes?: string | null;
  paymentStatus: PaymentStatus;
  payments: Array<{ amount: string | number; status: 'pending' | 'completed' }>;
  client: {
    user: {
      username: string;
      email: string;
      phone?: string | null;
    };
  };
  vehicle: {
    make: string;
    model: string;
    year: number;
    licensePlate: string;
  };
  box: {
    id: number;
    boxNumber: string;
    capacity: number;
  };
  orderServices: Array<{
    serviceId: number;
    service: {
      name: string;
      durationMinutes: number;
      standardPrice: string | number;
    };
    worker: {
      id: number;
      user: {
        username: string;
      };
    };
    actualDurationMinutes?: number | null;
    actualCost?: string | number | null;
  }>;
  orderParts: Array<{
    quantity: number;
    unitPrice: string | number;
    part: {
      name: string;
      article: string;
    };
  }>;
};

type Box = {
  id: number;
  boxNumber: string;
  capacity: number;
  isAvailable?: boolean;
};

type Mechanic = {
  id: number;
  user: {
    username: string;
  };
  isAvailable?: boolean;
};

type ClientOption = {
  id: number;
  username: string;
  email: string;
  phone?: string | null;
  client: {
    id: number;
  };
};

type VehicleOption = {
  id: number;
  make: string;
  model: string;
  year: number;
  vin: string;
  licensePlate: string;
};

type ServiceCatalogItem = {
  id: number;
  name: string;
  durationMinutes: number;
  standardPrice: string | number;
};

type EditForm = {
  startDate: string;
  startTime: string;
  boxId: string;
  mechanicId: string;
  notes: string;
};

type CreateOrderForm = {
  clientId: string;
  vehicleId: string;
  selectedServiceIds: number[];
  startDate: string;
  startTime: string;
  boxId: string;
  mechanicId: string;
  notes: string;
};

type CreateClientForm = {
  username: string;
  phone: string;
  email: string;
};

type CreateVehicleForm = {
  make: string;
  model: string;
  year: string;
  vin: string;
  licensePlate: string;
  kilometrage: string;
};

const emptyEditForm: EditForm = {
  startDate: '',
  startTime: '',
  boxId: '',
  mechanicId: '',
  notes: ''
};

const emptyCreateOrderForm: CreateOrderForm = {
  clientId: '',
  vehicleId: '',
  selectedServiceIds: [],
  startDate: '',
  startTime: '',
  boxId: '',
  mechanicId: '',
  notes: ''
};

const emptyCreateClientForm: CreateClientForm = {
  username: '',
  phone: '',
  email: ''
};

const emptyCreateVehicleForm: CreateVehicleForm = {
  make: '',
  model: '',
  year: String(new Date().getFullYear()),
  vin: '',
  licensePlate: '',
  kilometrage: ''
};

const paidAmount = (order: Order) =>
  order.payments
    .filter((payment) => payment.status === 'completed')
    .reduce((sum, payment) => sum + Number(payment.amount), 0);

const outstandingAmount = (order: Order) =>
  Math.max(0, Math.round((Number(order.totalAmount) - paidAmount(order)) * 100) / 100);

const isClosed = (order: Order) => order.status === 'completed' || order.status === 'canceled';

const mechanicNames = (order: Order) =>
  [...new Set(order.orderServices.map((line) => line.worker.user.username))].join(', ');

type View = 'upcoming' | 'all' | OrderStatus;

const VIEW_LABELS: Record<View, string> = {
  upcoming: 'Сьогодні й далі',
  all: 'Усі',
  planned: 'Заплановані',
  in_progress: 'В роботі',
  ready_for_delivery: 'Готові до видачі',
  completed: 'Завершені',
  canceled: 'Скасовані'
};

export const ManagerOrders: React.FC = () => {
  const navigate = useNavigate();
  const [orders, setOrders] = useState<Order[]>([]);
  const [boxes, setBoxes] = useState<Box[]>([]);
  const [mechanics, setMechanics] = useState<Mechanic[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [view, setView] = useState<View>('upcoming');
  const [payingOrder, setPayingOrder] = useState<Order | null>(null);
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [editingOrder, setEditingOrder] = useState<Order | null>(null);
  const [showEditModal, setShowEditModal] = useState(false);
  const [availableBoxes, setAvailableBoxes] = useState<Box[]>([]);
  const [availableMechanics, setAvailableMechanics] = useState<Mechanic[]>([]);
  const [editForm, setEditForm] = useState<EditForm>(emptyEditForm);
  const [editLoading, setEditLoading] = useState(false);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [createLoading, setCreateLoading] = useState(false);
  const [clients, setClients] = useState<ClientOption[]>([]);
  const [clientVehicles, setClientVehicles] = useState<VehicleOption[]>([]);
  const [serviceCatalog, setServiceCatalog] = useState<ServiceCatalogItem[]>([]);
  const [serviceSearch, setServiceSearch] = useState('');
  const [createForm, setCreateForm] = useState<CreateOrderForm>(emptyCreateOrderForm);
  const [createAvailableBoxes, setCreateAvailableBoxes] = useState<Box[]>([]);
  const [createAvailableMechanics, setCreateAvailableMechanics] = useState<Mechanic[]>([]);
  const [showCreateClientForm, setShowCreateClientForm] = useState(false);
  const [showCreateVehicleForm, setShowCreateVehicleForm] = useState(false);
  const [createClientForm, setCreateClientForm] = useState<CreateClientForm>(emptyCreateClientForm);
  const [createVehicleForm, setCreateVehicleForm] = useState<CreateVehicleForm>(emptyCreateVehicleForm);
  const [createClientLoading, setCreateClientLoading] = useState(false);
  const [createVehicleLoading, setCreateVehicleLoading] = useState(false);

  const loadOrders = async () => {
    try {
      const [ordersResponse, boxesResponse, mechanicsResponse] = await Promise.all([
        api.get<Order[]>('/orders'),
        api.get<Box[]>('/boxes'),
        api.get<Mechanic[]>('/workers/mechanics')
      ]);

      setOrders(ordersResponse.data);
      setBoxes(boxesResponse.data);
      setMechanics(mechanicsResponse.data);
    } catch {
      toast.error('Не вдалося завантажити замовлення');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOrders();
  }, []);

  const loadAvailability = async (order: Order, nextDate: string, nextTime: string) => {
    const startTime = `${nextDate}T${nextTime}:00`;
    const calculatedDuration =
      order.totalDurationMinutes ??
      order.orderServices.reduce((sum, service) => sum + (service.service.durationMinutes || 0), 0) ??
      60;
    const durationMinutes = Math.max(1, calculatedDuration);

    try {
      const [boxesResponse, mechanicsResponse] = await Promise.all([
        api.get<Box[]>('/boxes/available', {
          params: {
            startTime,
            durationMinutes,
            excludeOrderId: order.id
          }
        }),
        api.get<Mechanic[]>('/workers/mechanics/available', {
          params: {
            startTime,
            durationMinutes,
            excludeOrderId: order.id
          }
        })
      ]);

      setAvailableBoxes(boxesResponse.data.filter((box) => box.isAvailable));
      setAvailableMechanics(mechanicsResponse.data);
      setEditForm((current) => {
        const currentBoxId = String(order.box?.id ?? '');
        const currentMechanicId = String(order.orderServices[0]?.worker.id ?? '');

        return {
          ...current,
          boxId:
            boxesResponse.data.some((box) => box.isAvailable && String(box.id) === currentBoxId)
              ? currentBoxId
              : String(boxesResponse.data.find((box) => box.isAvailable)?.id ?? ''),
          mechanicId:
            mechanicsResponse.data.some((mechanic) => String(mechanic.id) === currentMechanicId)
              ? currentMechanicId
              : String(mechanicsResponse.data[0]?.id ?? '')
        };
      });
    } catch {
      setAvailableBoxes([]);
      setAvailableMechanics([]);
    }
  };

  useEffect(() => {
    if (!showEditModal || !editingOrder || !editForm.startDate || !editForm.startTime) {
      return;
    }

    loadAvailability(editingOrder, editForm.startDate, editForm.startTime);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showEditModal, editingOrder?.id, editForm.startDate, editForm.startTime]);

  useEffect(() => {
    if (!showCreateModal) {
      return;
    }

    loadClientVehicles(createForm.clientId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showCreateModal, createForm.clientId]);

  useEffect(() => {
    if (!showCreateModal) {
      return;
    }

    const durationMinutes = Math.max(
      1,
      createForm.selectedServiceIds.reduce((sum, serviceId) => {
        const service = serviceCatalog.find((item) => item.id === serviceId);
        return sum + Number(service?.durationMinutes || 0);
      }, 0)
    );

    loadCreateAvailability(createForm.startDate, createForm.startTime, durationMinutes);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showCreateModal, createForm.startDate, createForm.startTime, createForm.selectedServiceIds, serviceCatalog]);

  const orderGroups = useMemo(() => {
    const q = search.trim().toLowerCase();
    const today = toDateKey(new Date());

    const matching = orders.filter((order) => {
      // Незакриті авто з минулих днів менеджер теж має бачити: вони ще в сервісі.
      const matchesView =
        view === 'all' ||
        order.status === view ||
        (view === 'upcoming' &&
          order.status !== 'canceled' &&
          (toDateKey(order.startTime) >= today || !isClosed(order)));

      return (
        matchesView &&
        [
          `№${order.id}`,
          order.client.user.username,
          order.client.user.phone ?? '',
          order.vehicle.make,
          order.vehicle.model,
          order.vehicle.licensePlate,
          mechanicNames(order),
          order.notes ?? ''
        ]
          .join(' ')
          .toLowerCase()
          .includes(q)
      );
    });

    const byDay = new Map<string, Order[]>();
    for (const order of matching) {
      const day = toDateKey(order.startTime);
      byDay.set(day, [...(byDay.get(day) ?? []), order]);
    }

    // Майбутнє читають від найближчого дня, історію — від останнього.
    const direction = view === 'completed' || view === 'canceled' || view === 'all' ? -1 : 1;

    return [...byDay.entries()]
      .sort(([left], [right]) => left.localeCompare(right) * direction)
      .map(([day, dayOrders]) => ({
        day,
        orders: dayOrders.sort((left, right) => left.startTime.localeCompare(right.startTime))
      }));
  }, [orders, search, view]);

  const stats = useMemo(() => {
    const today = toDateKey(new Date());
    const open = orders.filter((order) => !isClosed(order));

    return {
      today: orders.filter(
        (order) => order.status !== 'canceled' && toDateKey(order.startTime) === today
      ).length,
      inProgress: open.filter((order) => order.status === 'in_progress').length,
      ready: open.filter((order) => order.status === 'ready_for_delivery').length,
      debt: orders
        .filter((order) => order.status === 'completed' || order.status === 'ready_for_delivery')
        .reduce((sum, order) => sum + outstandingAmount(order), 0)
    };
  }, [orders]);

  const createDurationMinutes = useMemo(() => {
    if (!createForm.selectedServiceIds.length) {
      return 1;
    }

    const duration = createForm.selectedServiceIds.reduce((sum, serviceId) => {
      const service = serviceCatalog.find((item) => item.id === serviceId);
      return sum + Number(service?.durationMinutes || 0);
    }, 0);

    return Math.max(1, duration);
  }, [createForm.selectedServiceIds, serviceCatalog]);

  const filteredServiceCatalog = useMemo(() => {
    const q = serviceSearch.trim().toLowerCase();

    if (!q) {
      return serviceCatalog;
    }

    return serviceCatalog.filter((service) => {
      return [service.name, String(service.durationMinutes ?? '')]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [serviceCatalog, serviceSearch]);

  const loadCreateResources = async () => {
    try {
      const [clientsResponse, servicesResponse] = await Promise.all([
        api.get<ClientOption[]>('/users/clients'),
        api.get<ServiceCatalogItem[]>('/services')
      ]);

      setClients(clientsResponse.data);
      setServiceCatalog(servicesResponse.data);
    } catch {
      toast.error('Не вдалося завантажити дані для створення замовлення');
    }
  };

  const loadClientVehicles = async (clientId: string) => {
    if (!clientId) {
      setClientVehicles([]);
      setCreateForm((current) => ({
        ...current,
        vehicleId: ''
      }));
      return;
    }

    try {
      const response = await api.get<VehicleOption[]>(`/vehicles/client/${clientId}`);
      setClientVehicles(response.data);
      setCreateForm((current) => ({
        ...current,
        vehicleId: response.data.some((vehicle) => String(vehicle.id) === current.vehicleId)
          ? current.vehicleId
          : String(response.data[0]?.id ?? '')
      }));
    } catch {
      setClientVehicles([]);
      setCreateForm((current) => ({
        ...current,
        vehicleId: ''
      }));
      toast.error('Не вдалося завантажити авто клієнта');
    }
  };

  const loadCreateAvailability = async (startDate: string, startTime: string, durationMinutes: number) => {
    if (!startDate || !startTime) {
      setCreateAvailableBoxes([]);
      setCreateAvailableMechanics([]);
      setCreateForm((current) => ({ ...current, boxId: '', mechanicId: '' }));
      return;
    }

    const start = `${startDate}T${startTime}:00`;

    try {
      const [boxesResponse, mechanicsResponse] = await Promise.all([
        api.get<Box[]>('/boxes/available', {
          params: {
            startTime: start,
            durationMinutes
          }
        }),
        api.get<Mechanic[]>('/workers/mechanics/available', {
          params: {
            startTime: start,
            durationMinutes
          }
        })
      ]);

      const availableBox = boxesResponse.data.find((box) => box.isAvailable);
      setCreateAvailableBoxes(boxesResponse.data.filter((box) => box.isAvailable));
      setCreateAvailableMechanics(mechanicsResponse.data);
      setCreateForm((current) => ({
        ...current,
        boxId: boxesResponse.data.some((box) => box.isAvailable && String(box.id) === current.boxId)
          ? current.boxId
          : String(availableBox?.id ?? ''),
        mechanicId: mechanicsResponse.data.some((mechanic) => String(mechanic.id) === current.mechanicId)
          ? current.mechanicId
          : String(mechanicsResponse.data[0]?.id ?? '')
      }));
    } catch {
      setCreateAvailableBoxes([]);
      setCreateAvailableMechanics([]);
      setCreateForm((current) => ({ ...current, boxId: '', mechanicId: '' }));
      toast.error('Не вдалося завантажити доступність на вибраний час');
    }
  };

  const openCreateModal = async () => {
    setShowCreateModal(true);
    setCreateForm(emptyCreateOrderForm);
    setServiceSearch('');
    setShowCreateClientForm(false);
    setShowCreateVehicleForm(false);
    setCreateClientForm(emptyCreateClientForm);
    setCreateVehicleForm(emptyCreateVehicleForm);
    setClientVehicles([]);
    setCreateAvailableBoxes([]);
    setCreateAvailableMechanics([]);
    await loadCreateResources();
  };

  const createClientByManager = async () => {
    if (!createClientForm.username.trim() || !createClientForm.phone.trim()) {
      toast.error('Вкажіть імʼя та телефон клієнта');
      return;
    }

    setCreateClientLoading(true);

    try {
      const response = await api.post('/users/clients', {
        username: createClientForm.username.trim(),
        phone: createClientForm.phone.trim(),
        email: createClientForm.email.trim() || undefined
      });

      toast.success('Клієнта створено');
      setShowCreateClientForm(false);
      setCreateClientForm(emptyCreateClientForm);
      await loadCreateResources();
      setCreateForm((current) => ({
        ...current,
        clientId: String(response.data.clientId)
      }));
      await loadClientVehicles(String(response.data.clientId));
    } catch (error) {
      toast.error(getApiErrorMessage(error, 'Не вдалося створити клієнта'));
    } finally {
      setCreateClientLoading(false);
    }
  };

  const createVehicleForClient = async () => {
    if (!createForm.clientId) {
      toast.error('Спочатку оберіть клієнта');
      return;
    }

    if (
      !createVehicleForm.make.trim() ||
      !createVehicleForm.model.trim() ||
      !createVehicleForm.vin.trim() ||
      !createVehicleForm.licensePlate.trim()
    ) {
      toast.error('Заповніть обовʼязкові поля авто');
      return;
    }

    setCreateVehicleLoading(true);

    try {
      const response = await api.post<VehicleOption>('/vehicles', {
        clientId: Number(createForm.clientId),
        make: createVehicleForm.make.trim(),
        model: createVehicleForm.model.trim(),
        year: Number(createVehicleForm.year),
        vin: createVehicleForm.vin.trim(),
        licensePlate: createVehicleForm.licensePlate.trim(),
        kilometrage: createVehicleForm.kilometrage ? Number(createVehicleForm.kilometrage) : undefined
      });

      toast.success('Авто додано');
      setShowCreateVehicleForm(false);
      setCreateVehicleForm(emptyCreateVehicleForm);
      await loadClientVehicles(createForm.clientId);
      setCreateForm((current) => ({
        ...current,
        vehicleId: String(response.data.id)
      }));
    } catch (error) {
      toast.error(getApiErrorMessage(error, 'Не вдалося додати авто'));
    } finally {
      setCreateVehicleLoading(false);
    }
  };

  const submitCreateOrder = async () => {
    if (!createForm.clientId || !createForm.vehicleId) {
      toast.error('Оберіть клієнта та авто');
      return;
    }

    if (!createForm.selectedServiceIds.length) {
      toast.error('Оберіть хоча б одну послугу');
      return;
    }

    if (!createForm.startDate || !createForm.startTime) {
      toast.error('Оберіть дату та час');
      return;
    }

    if (!createForm.mechanicId) {
      toast.error('Оберіть механіка');
      return;
    }

    setCreateLoading(true);

    try {
      await api.post('/orders', {
        clientId: Number(createForm.clientId),
        vehicleId: Number(createForm.vehicleId),
        boxId: createForm.boxId ? Number(createForm.boxId) : undefined,
        startTime: `${createForm.startDate}T${createForm.startTime}:00`,
        notes: createForm.notes.trim() || undefined,
        services: createForm.selectedServiceIds.map((serviceId) => ({
          serviceId,
          workerId: Number(createForm.mechanicId)
        }))
      });

      toast.success('Замовлення створено');
      setShowCreateModal(false);
      setCreateForm(emptyCreateOrderForm);
      setClientVehicles([]);
      setCreateAvailableBoxes([]);
      setCreateAvailableMechanics([]);
      await loadOrders();
    } catch (error) {
      toast.error(getApiErrorMessage(error, 'Не вдалося створити замовлення'));
    } finally {
      setCreateLoading(false);
    }
  };

  const openDetails = (order: Order) => {
    setSelectedOrder(order);
  };

  const openEdit = (order: Order) => {
    setEditingOrder(order);
    setEditForm({
      startDate: toDateKey(order.startTime),
      startTime: toTimeKey(order.startTime),
      boxId: String(order.box?.id ?? ''),
      mechanicId: String(order.orderServices[0]?.worker.id ?? ''),
      notes: order.notes ?? ''
    });
    setShowEditModal(true);
  };

  const refreshOrderInState = (updatedOrder: Order) => {
    setOrders((current) => current.map((order) => (order.id === updatedOrder.id ? updatedOrder : order)));
    setSelectedOrder((current) => (current?.id === updatedOrder.id ? updatedOrder : current));
    setEditingOrder((current) => (current?.id === updatedOrder.id ? updatedOrder : current));
  };

  const saveEdit = async () => {
    if (!editingOrder) return;
    if (!editForm.startDate || !editForm.startTime || !editForm.boxId || !editForm.mechanicId) {
      toast.error('Заповніть бокс, механіка, дату та час');
      return;
    }

    setEditLoading(true);

    try {
      const startTime = `${editForm.startDate}T${editForm.startTime}:00`;
      const nextBoxId = Number(editForm.boxId);
      const nextMechanicId = Number(editForm.mechanicId);

      const updated = await api.put<Order>(`/orders/${editingOrder.id}`, {
        boxId: nextBoxId,
        startTime,
        notes: editForm.notes.trim(),
        workerId: nextMechanicId !== editingOrder.orderServices[0]?.worker.id ? nextMechanicId : undefined
      });

      toast.success('Замовлення оновлено');
      refreshOrderInState(updated.data);
      setShowEditModal(false);
      setEditingOrder(null);
      setEditForm(emptyEditForm);
      loadOrders();
    } catch (error) {
      toast.error(getApiErrorMessage(error, 'Не вдалося оновити замовлення'));
    } finally {
      setEditLoading(false);
    }
  };

  const cancelOrder = async (orderId: number) => {
    if (!confirm('Скасувати замовлення? Деталі повернуться на склад.')) return;

    try {
      const response = await api.post(`/orders/${orderId}/cancel`);
      refreshOrderInState(response.data);
      toast.success('Замовлення скасовано');
    } catch (error) {
      toast.error(getApiErrorMessage(error, 'Не вдалося скасувати замовлення'));
    }
  };

  const deleteOrder = async (orderId: number) => {
    if (!confirm('Видалити це замовлення?')) return;

    try {
      await api.delete(`/orders/${orderId}`);
      setOrders((current) => current.filter((order) => order.id !== orderId));
      setSelectedOrder((current) => (current?.id === orderId ? null : current));
      toast.success('Замовлення видалено');
    } catch (error) {
      toast.error(getApiErrorMessage(error, 'Не вдалося видалити замовлення'));
    }
  };

  if (loading) {
    return <div className="p-8 text-center text-gray-600">Завантаження замовлень...</div>;
  }

  return (
    <div className="container mx-auto max-w-screen-xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-bold text-gray-900 sm:text-3xl">Замовлення</h1>
        <Button size="lg" onClick={openCreateModal}>
          <Plus />
          Створити замовлення
        </Button>
      </div>

      <dl className="mb-6 grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-gray-200 bg-gray-200 lg:grid-cols-4">
        {[
          { label: 'Записів на сьогодні', value: stats.today },
          { label: 'Авто в роботі', value: stats.inProgress },
          { label: 'Чекають на видачу', value: stats.ready },
          { label: 'Борг за готові роботи', value: formatMoney(stats.debt) }
        ].map((item) => (
          <div key={item.label} className="bg-white px-4 py-3 sm:px-5 sm:py-4">
            <dt className="text-sm text-gray-600">{item.label}</dt>
            <dd className="mt-1 text-2xl font-bold tabular-nums text-gray-900">{item.value}</dd>
          </div>
        ))}
      </dl>

      <div className="mb-6 flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-gray-400" />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Клієнт, телефон, номер авто або механік"
            aria-label="Пошук замовлень"
            className="w-full rounded-lg border border-gray-300 bg-white py-2.5 pl-10 pr-4"
          />
        </div>
        <select
          value={view}
          onChange={(event) => setView(event.target.value as View)}
          aria-label="Які замовлення показати"
          className="rounded-lg border border-gray-300 bg-white px-4 py-2.5"
        >
          {Object.entries(VIEW_LABELS).map(([value, label]) => (
            <option key={value} value={value}>{label}</option>
          ))}
        </select>
      </div>

      {orderGroups.length === 0 ? (
        <div className="rounded-xl border border-gray-200 bg-white p-12 text-center">
          <CalendarDays className="mx-auto mb-3 h-10 w-10 text-gray-400" />
          <p className="text-lg text-gray-900">
            {search ? 'За цим запитом нічого немає' : 'Тут поки немає замовлень'}
          </p>
          <p className="mt-1 text-gray-600">
            {search ? 'Перевірте номер або оберіть «Усі» у списку праворуч.' : 'Створіть перше, коли клієнт зателефонує.'}
          </p>
        </div>
      ) : (
        <div className="space-y-7">
          {orderGroups.map((group) => (
            <section key={group.day}>
              <h2 className="mb-2 text-base font-semibold text-gray-900">{formatDayHeading(group.day)}</h2>
              <ul className="divide-y divide-gray-200 overflow-hidden rounded-xl border border-gray-200 bg-white">
                {group.orders.map((order) => (
                  <li key={order.id} className="relative">
                    <span aria-hidden="true" className={`absolute inset-y-0 left-0 w-1 ${ORDER_STATUS[order.status].bar}`} />
                    <button
                      onClick={() => openDetails(order)}
                      className={`grid w-full grid-cols-[3.25rem_1fr_auto] items-start gap-x-3 gap-y-2 py-4 pl-5 pr-3 text-left hover:bg-gray-50 lg:grid-cols-[3.25rem_17rem_1fr_11rem_9rem_1.25rem] lg:items-center lg:gap-x-5 ${
                        order.status === 'canceled' ? 'opacity-60' : ''
                      }`}
                    >
                      <span className="text-lg font-bold tabular-nums text-gray-900">{formatTime(order.startTime)}</span>
                      <span className="min-w-0 space-y-1.5">
                        <span className="flex items-center gap-2">
                          <LicensePlate value={order.vehicle.licensePlate} />
                          <span className="hidden lg:inline-flex"><StatusBadge status={order.status} /></span>
                        </span>
                        <span className="block truncate text-sm font-normal text-gray-600">
                          {order.vehicle.make} {order.vehicle.model}
                        </span>
                      </span>
                      <span className="col-span-3 col-start-1 row-start-2 min-w-0 lg:col-span-1 lg:col-start-auto lg:row-start-auto">
                        <span className="block font-medium text-gray-900">{order.client.user.username}</span>
                        <span className="block truncate text-sm font-normal text-gray-600">
                          {order.orderServices.map((line) => line.service.name).join(', ') || 'Послуги ще не додані'}
                        </span>
                      </span>
                      <span className="hidden min-w-0 text-sm font-normal text-gray-600 lg:block">
                        <span className="block truncate">{mechanicNames(order) || 'Без механіка'}</span>
                        <span className="block">Бокс {order.box.boxNumber}</span>
                      </span>
                      <span className="flex flex-col items-end gap-1">
                        <span className="font-bold tabular-nums text-gray-900">{formatMoney(order.totalAmount)}</span>
                        {order.status !== 'canceled' && <PaymentLabel status={order.paymentStatus} />}
                      </span>
                      <ChevronRight className="hidden h-5 w-5 text-gray-400 lg:block" />
                      <span className="col-span-3 lg:hidden"><StatusBadge status={order.status} /></span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}

      {payingOrder && (
        <PaymentModal
          orderId={payingOrder.id}
          outstanding={outstandingAmount(payingOrder)}
          onClose={() => setPayingOrder(null)}
          onPaid={async () => {
            const response = await api.get<Order>(`/orders/${payingOrder.id}`);
            refreshOrderInState(response.data);
            setPayingOrder(null);
          }}
        />
      )}

      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="max-h-[92vh] w-full max-w-5xl overflow-y-auto rounded-xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b p-6">
              <div>
                <h2 className="text-2xl font-bold text-gray-900">Нове замовлення</h2>
                <p className="text-sm text-gray-500">Для клієнта, який зателефонував або приїхав</p>
              </div>
              <button onClick={() => setShowCreateModal(false)} className="rounded-lg p-2 hover:bg-gray-100">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-6 p-6">
              <div className="rounded-lg border border-gray-200 p-4">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                  <h3 className="font-semibold text-gray-900">1. Клієнт</h3>
                  <button
                    onClick={() => setShowCreateClientForm((current) => !current)}
                    className="rounded-xl border border-blue-200 px-3 py-1.5 text-sm text-blue-700 hover:bg-blue-50"
                  >
                    {showCreateClientForm ? 'Сховати форму клієнта' : 'Додати нового клієнта'}
                  </button>
                </div>

                <select
                  value={createForm.clientId}
                  onChange={(event) =>
                    setCreateForm((state) => ({
                      ...state,
                      clientId: event.target.value,
                      vehicleId: ''
                    }))
                  }
                  className="w-full rounded-lg border border-gray-300 px-4 py-2.5"
                >
                  <option value="">Оберіть клієнта</option>
                  {clients.map((client) => (
                    <option key={client.client.id} value={client.client.id}>
                      {client.username} {client.phone ? `• ${client.phone}` : ''}
                    </option>
                  ))}
                </select>

                {showCreateClientForm && (
                  <div className="mt-4 grid gap-3 md:grid-cols-3">
                    <input
                      value={createClientForm.username}
                      onChange={(event) =>
                        setCreateClientForm((state) => ({ ...state, username: event.target.value }))
                      }
                      placeholder="Імʼя та прізвище клієнта"
                      className="rounded-lg border border-gray-300 px-4 py-2.5"
                    />
                    <input
                      value={createClientForm.phone}
                      onChange={(event) =>
                        setCreateClientForm((state) => ({ ...state, phone: event.target.value }))
                      }
                      placeholder="Телефон"
                      className="rounded-lg border border-gray-300 px-4 py-2.5"
                    />
                    <input
                      value={createClientForm.email}
                      onChange={(event) =>
                        setCreateClientForm((state) => ({ ...state, email: event.target.value }))
                      }
                      placeholder="Email (необов'язково)"
                      className="rounded-lg border border-gray-300 px-4 py-2.5"
                    />
                    <div className="md:col-span-3 flex justify-end">
                      <Button onClick={createClientByManager} disabled={createClientLoading}>
                        {createClientLoading ? 'Створення...' : 'Створити клієнта'}
                      </Button>
                    </div>
                  </div>
                )}
              </div>

              <div className="rounded-lg border border-gray-200 p-4">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                  <h3 className="font-semibold text-gray-900">2. Автомобіль</h3>
                  <button
                    onClick={() => setShowCreateVehicleForm((current) => !current)}
                    className="rounded-xl border border-blue-200 px-3 py-1.5 text-sm text-blue-700 hover:bg-blue-50"
                  >
                    {showCreateVehicleForm ? 'Сховати форму авто' : 'Додати нове авто'}
                  </button>
                </div>

                <select
                  value={createForm.vehicleId}
                  onChange={(event) =>
                    setCreateForm((state) => ({
                      ...state,
                      vehicleId: event.target.value
                    }))
                  }
                  className="w-full rounded-lg border border-gray-300 px-4 py-2.5"
                  disabled={!createForm.clientId}
                >
                  <option value="">Оберіть авто</option>
                  {clientVehicles.map((vehicle) => (
                    <option key={vehicle.id} value={vehicle.id}>
                      {vehicle.make} {vehicle.model} ({vehicle.year}) • {vehicle.licensePlate}
                    </option>
                  ))}
                </select>

                {showCreateVehicleForm && (
                  <div className="mt-4 grid gap-3 md:grid-cols-2">
                    <input
                      value={createVehicleForm.make}
                      onChange={(event) =>
                        setCreateVehicleForm((state) => ({ ...state, make: event.target.value }))
                      }
                      placeholder="Марка"
                      className="rounded-lg border border-gray-300 px-4 py-2.5"
                    />
                    <input
                      value={createVehicleForm.model}
                      onChange={(event) =>
                        setCreateVehicleForm((state) => ({ ...state, model: event.target.value }))
                      }
                      placeholder="Модель"
                      className="rounded-lg border border-gray-300 px-4 py-2.5"
                    />
                    <input
                      type="number"
                      value={createVehicleForm.year}
                      onChange={(event) =>
                        setCreateVehicleForm((state) => ({ ...state, year: event.target.value }))
                      }
                      placeholder="Рік"
                      className="rounded-lg border border-gray-300 px-4 py-2.5"
                    />
                    <input
                      value={createVehicleForm.licensePlate}
                      onChange={(event) =>
                        setCreateVehicleForm((state) => ({ ...state, licensePlate: event.target.value }))
                      }
                      placeholder="Номерний знак"
                      className="rounded-lg border border-gray-300 px-4 py-2.5"
                    />
                    <input
                      value={createVehicleForm.vin}
                      onChange={(event) =>
                        setCreateVehicleForm((state) => ({ ...state, vin: event.target.value }))
                      }
                      placeholder="VIN"
                      className="rounded-lg border border-gray-300 px-4 py-2.5"
                    />
                    <input
                      type="number"
                      value={createVehicleForm.kilometrage}
                      onChange={(event) =>
                        setCreateVehicleForm((state) => ({ ...state, kilometrage: event.target.value }))
                      }
                      placeholder="Пробіг (необов'язково)"
                      className="rounded-lg border border-gray-300 px-4 py-2.5"
                    />
                    <div className="md:col-span-2 flex justify-end">
                      <Button onClick={createVehicleForClient} disabled={createVehicleLoading || !createForm.clientId}>
                        {createVehicleLoading ? 'Додавання...' : 'Додати авто'}
                      </Button>
                    </div>
                  </div>
                )}
              </div>

              <div className="rounded-lg border border-gray-200 p-4">
                <h3 className="font-semibold text-gray-900">3. Послуги, графік і призначення</h3>

                <div className="mt-3 grid gap-4 lg:grid-cols-2">
                  <div>
                    <p className="mb-2 text-sm font-medium text-gray-600">Послуги</p>
                    <div className="mb-3">
                      <div className="relative">
                        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                        <input
                          value={serviceSearch}
                          onChange={(event) => setServiceSearch(event.target.value)}
                          placeholder="Пошук послуг..."
                          className="w-full rounded-lg border border-gray-300 py-2.5 pl-10 pr-4 text-sm"
                        />
                      </div>
                    </div>
                    <div className="max-h-48 space-y-2 overflow-y-auto rounded-lg border border-gray-200 p-3">
                      {filteredServiceCatalog.map((service) => {
                        const selected = createForm.selectedServiceIds.includes(service.id);
                        return (
                          <label key={service.id} className="flex cursor-pointer items-center justify-between gap-3 rounded-xl px-2 py-1.5 hover:bg-gray-50">
                            <span className="text-sm text-gray-800">{service.name}</span>
                            <div className="flex items-center gap-3 text-xs text-gray-500">
                              <span>{service.durationMinutes} хв, {formatMoney(service.standardPrice)}</span>
                              <input
                                type="checkbox"
                                checked={selected}
                                onChange={(event) =>
                                  setCreateForm((state) => ({
                                    ...state,
                                    selectedServiceIds: event.target.checked
                                      ? [...state.selectedServiceIds, service.id]
                                      : state.selectedServiceIds.filter((id) => id !== service.id)
                                  }))
                                }
                              />
                            </div>
                          </label>
                        );
                      })}
                      {!filteredServiceCatalog.length ? (
                        <div className="px-2 py-6 text-center text-sm text-gray-500">
                          Послуг не знайдено
                        </div>
                      ) : null}
                    </div>
                  </div>

                  <div className="space-y-3">
                    <div className="grid gap-3 sm:grid-cols-2">
                      <input
                        type="date"
                        value={createForm.startDate}
                        onChange={(event) =>
                          setCreateForm((state) => ({ ...state, startDate: event.target.value }))
                        }
                        className="rounded-lg border border-gray-300 px-4 py-2.5"
                      />
                      <input
                        type="time"
                        value={createForm.startTime}
                        onChange={(event) =>
                          setCreateForm((state) => ({ ...state, startTime: event.target.value }))
                        }
                        className="rounded-lg border border-gray-300 px-4 py-2.5"
                      />
                    </div>

                    <select
                      value={createForm.boxId}
                      onChange={(event) =>
                        setCreateForm((state) => ({ ...state, boxId: event.target.value }))
                      }
                      className="w-full rounded-lg border border-gray-300 px-4 py-2.5"
                    >
                      <option value="">Автовибір боксу</option>
                      {createAvailableBoxes.map((box) => (
                        <option key={box.id} value={box.id}>
                          Бокс {box.boxNumber}
                        </option>
                      ))}
                    </select>

                    <select
                      value={createForm.mechanicId}
                      onChange={(event) =>
                        setCreateForm((state) => ({ ...state, mechanicId: event.target.value }))
                      }
                      className="w-full rounded-lg border border-gray-300 px-4 py-2.5"
                    >
                      <option value="">Оберіть механіка</option>
                      {createAvailableMechanics.map((mechanic) => (
                        <option key={mechanic.id} value={mechanic.id}>
                          {mechanic.user.username}
                        </option>
                      ))}
                    </select>

                    <p className="text-xs text-gray-500">
                      Тривалість за обраними послугами: {createDurationMinutes} хв
                    </p>
                  </div>
                </div>

                <textarea
                  value={createForm.notes}
                  onChange={(event) =>
                    setCreateForm((state) => ({ ...state, notes: event.target.value }))
                  }
                  placeholder="Коментар до замовлення"
                  className="mt-4 min-h-24 w-full rounded-lg border border-gray-300 px-4 py-3"
                />
              </div>

              <div className="flex justify-end gap-3">
                <button
                  onClick={() => setShowCreateModal(false)}
                  className="rounded-lg border border-gray-300 px-5 py-2 text-gray-700 hover:bg-gray-50"
                >
                  Скасувати
                </button>
                <Button onClick={submitCreateOrder} disabled={createLoading}>
                  {createLoading ? 'Створення...' : 'Створити замовлення'}
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {selectedOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-xl bg-white shadow-xl">
            <div className="flex items-start justify-between gap-4 border-b p-5 sm:p-6">
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-3">
                  <h2 className="text-xl font-bold text-gray-900 sm:text-2xl">Замовлення №{selectedOrder.id}</h2>
                  <StatusBadge status={selectedOrder.status} />
                </div>
                <div className="flex flex-wrap items-center gap-3 text-gray-600">
                  <LicensePlate value={selectedOrder.vehicle.licensePlate} size="lg" />
                  <span>{selectedOrder.vehicle.make} {selectedOrder.vehicle.model}, {selectedOrder.vehicle.year}</span>
                </div>
              </div>
              <button onClick={() => setSelectedOrder(null)} aria-label="Закрити" className="rounded-lg p-2 hover:bg-gray-100">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid gap-8 p-5 sm:p-6 md:grid-cols-[15rem_1fr]">
              <dl className="space-y-4 text-sm">
                <div>
                  <dt className="text-gray-600">Клієнт</dt>
                  <dd className="font-medium text-gray-900">{selectedOrder.client.user.username}</dd>
                  {selectedOrder.client.user.phone && (
                    <dd>
                      <a href={`tel:${selectedOrder.client.user.phone}`} className="text-blue-600 hover:underline">
                        {selectedOrder.client.user.phone}
                      </a>
                    </dd>
                  )}
                </div>
                <div>
                  <dt className="text-gray-600">Дата і час</dt>
                  <dd className="font-medium text-gray-900">{formatDateTime(selectedOrder.startTime)}</dd>
                </div>
                <div>
                  <dt className="text-gray-600">Бокс</dt>
                  <dd className="font-medium text-gray-900">{selectedOrder.box.boxNumber}</dd>
                </div>
                {selectedOrder.notes && (
                  <div>
                    <dt className="text-gray-600">Примітки</dt>
                    <dd className="whitespace-pre-line text-gray-900">{selectedOrder.notes}</dd>
                  </div>
                )}
              </dl>

              <div className="space-y-6">
                <div>
                  <h3 className="mb-1 font-semibold">Роботи</h3>
                  <ul className="divide-y divide-gray-200">
                    {selectedOrder.orderServices.map((line) => (
                      <li key={line.serviceId} className="flex items-baseline justify-between gap-4 py-2 text-sm">
                        <span>
                          <span className="block text-gray-900">{line.service.name}</span>
                          <span className="text-gray-600">
                            {line.worker.user.username}{line.actualCost == null ? ', ще не виконано' : ''}
                          </span>
                        </span>
                        <span className="whitespace-nowrap tabular-nums">
                          {formatMoney(line.actualCost ?? line.service.standardPrice)}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div>
                  <h3 className="mb-1 font-semibold">Деталі</h3>
                  {selectedOrder.orderParts.length ? (
                    <ul className="divide-y divide-gray-200">
                      {selectedOrder.orderParts.map((line, index) => (
                        <li key={index} className="flex items-baseline justify-between gap-4 py-2 text-sm">
                          <span>{line.part.name} × {line.quantity}</span>
                          <span className="whitespace-nowrap tabular-nums">
                            {formatMoney(Number(line.unitPrice) * line.quantity)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-sm text-gray-600">Деталі ще не додані</p>
                  )}
                </div>

                <dl className="space-y-1 border-t border-gray-300 pt-4">
                  <div className="flex justify-between text-lg font-bold">
                    <dt>Усього</dt>
                    <dd className="tabular-nums">{formatMoney(selectedOrder.totalAmount)}</dd>
                  </div>
                  <div className="flex justify-between text-sm text-gray-600">
                    <dt>Сплачено</dt>
                    <dd className="tabular-nums">{formatMoney(paidAmount(selectedOrder))}</dd>
                  </div>
                  {selectedOrder.status !== 'canceled' && (
                    <div className="flex justify-between text-sm text-gray-600">
                      <dt>До сплати</dt>
                      <dd className="tabular-nums">{formatMoney(outstandingAmount(selectedOrder))}</dd>
                    </div>
                  )}
                </dl>
              </div>
            </div>

            <div className="flex flex-wrap gap-2 border-t bg-gray-50 p-4 sm:px-6">
              {selectedOrder.status !== 'canceled' && outstandingAmount(selectedOrder) > 0 && (
                <Button onClick={() => setPayingOrder(selectedOrder)}>
                  <Wallet />
                  Прийняти оплату
                </Button>
              )}
              {selectedOrder.status !== 'canceled' && (
                <Button variant="outline" onClick={() => navigate(`/orders/${selectedOrder.id}/print`)}>
                  <Printer />
                  Друк
                </Button>
              )}
              {!isClosed(selectedOrder) && (
                <>
                  <Button variant="outline" onClick={() => openEdit(selectedOrder)}>
                    <Edit2 />
                    Редагувати
                  </Button>
                  <Button variant="outline" onClick={() => cancelOrder(selectedOrder.id)} className="text-red-700 sm:ml-auto">
                    Скасувати замовлення
                  </Button>
                </>
              )}
              {selectedOrder.status === 'canceled' && (
                <Button variant="outline" onClick={() => deleteOrder(selectedOrder.id)} className="text-red-700">
                  <Trash2 />
                  Видалити
                </Button>
              )}
            </div>
          </div>
        </div>
      )}

      {showEditModal && editingOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b p-6">
              <div>
                <h2 className="text-2xl font-bold text-gray-900">Редагувати замовлення #{editingOrder.id}</h2>
                <p className="text-sm text-gray-500">Можна змінити час, бокс, механіка та примітки</p>
              </div>
              <button onClick={() => setShowEditModal(false)} className="rounded-lg p-2 hover:bg-gray-100">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-6 p-6">
              <div className="grid gap-4 md:grid-cols-2">
                <label className="space-y-2">
                  <span className="text-sm font-medium text-gray-600">Дата</span>
                  <input
                    type="date"
                    value={editForm.startDate}
                    onChange={(event) =>
                      setEditForm((state) => ({ ...state, startDate: event.target.value }))
                    }
                    className="w-full rounded-lg border border-gray-300 px-4 py-2.5"
                  />
                </label>

                <label className="space-y-2">
                  <span className="text-sm font-medium text-gray-600">Час</span>
                  <input
                    type="time"
                    value={editForm.startTime}
                    onChange={(event) =>
                      setEditForm((state) => ({ ...state, startTime: event.target.value }))
                    }
                    className="w-full rounded-lg border border-gray-300 px-4 py-2.5"
                  />
                </label>
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <label className="space-y-2">
                  <span className="text-sm font-medium text-gray-600">Бокс</span>
                  <select
                    value={editForm.boxId}
                    onChange={(event) => setEditForm((state) => ({ ...state, boxId: event.target.value }))}
                    className="w-full rounded-lg border border-gray-300 px-4 py-2.5"
                  >
                    <option value="">Оберіть бокс</option>
                    {availableBoxes.map((box) => (
                      <option key={box.id} value={box.id}>
                        Бокс {box.boxNumber}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-2">
                  <span className="text-sm font-medium text-gray-600">Механік</span>
                  <select
                    value={editForm.mechanicId}
                    onChange={(event) =>
                      setEditForm((state) => ({ ...state, mechanicId: event.target.value }))
                    }
                    className="w-full rounded-lg border border-gray-300 px-4 py-2.5"
                  >
                    <option value="">Оберіть механіка</option>
                    {availableMechanics.map((mechanic) => (
                      <option key={mechanic.id} value={mechanic.id}>
                        {mechanic.user.username}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <label className="block space-y-2">
                <span className="text-sm font-medium text-gray-600">Примітки</span>
                <textarea
                  value={editForm.notes}
                  onChange={(event) => setEditForm((state) => ({ ...state, notes: event.target.value }))}
                  className="min-h-28 w-full rounded-lg border border-gray-300 px-4 py-3"
                />
              </label>

              <div className="rounded-lg border border-gray-200 bg-gray-50 p-4 text-sm text-gray-600">
                <p className="font-medium text-gray-900">Зараз призначено</p>
                <p className="mt-1">
                  {editingOrder.orderServices.map((line) => line.worker.user.username).join(', ') || 'Механік не призначений'}
                </p>
                <p className="mt-1">
                  Вільно в цей час: боксів {availableBoxes.length}, механіків {availableMechanics.length}
                </p>
              </div>

              <div className="flex justify-end gap-3">
                <button
                  onClick={() => setShowEditModal(false)}
                  className="rounded-lg border border-gray-300 px-5 py-2 text-gray-700 hover:bg-gray-50"
                >
                  Скасувати
                </button>
                <Button onClick={saveEdit} disabled={editLoading}>
                  {editLoading ? 'Збереження...' : 'Зберегти зміни'}
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
