import React, { useEffect, useState } from 'react';
import { ArrowLeft, Printer } from 'lucide-react';
import { useNavigate, useParams } from 'react-router-dom';
import api from '../api/axios';
import { Button } from '../components/ui/button';
import { formatDate, formatDateTime, getApiErrorMessage } from '../lib/format';
import { SHOP } from '../lib/shop';

type PrintableOrder = {
  id: number;
  orderDate: string;
  startTime: string;
  totalAmount: string | number;
  notes?: string | null;
  client: { user: { username: string; phone?: string | null } };
  vehicle: {
    make: string;
    model: string;
    year: number;
    licensePlate: string;
    vin: string;
    kilometrage?: number | null;
  };
  orderServices: Array<{
    serviceId: number;
    service: { name: string; standardPrice: string | number };
    worker: { user: { username: string } };
    actualCost?: string | number | null;
  }>;
  orderParts: Array<{
    partId: number;
    quantity: number;
    unitPrice: string | number;
    part: { name: string; article: string };
  }>;
  payments: Array<{ amount: string | number; status: 'pending' | 'completed' }>;
};

const DOCUMENTS = {
  order: {
    title: 'Наряд-замовлення',
    statement: 'З переліком робіт, деталей і вартістю згоден. Автомобіль передано у сервіс.'
  },
  act: {
    title: 'Акт виконаних робіт',
    statement: 'Роботи виконано, автомобіль отримано. Претензій щодо обсягу та якості робіт немає.'
  }
} as const;

const amount = (value: number) =>
  value.toLocaleString('uk-UA', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const OrderPrint: React.FC = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const [order, setOrder] = useState<PrintableOrder | null>(null);
  const [error, setError] = useState('');
  const [kind, setKind] = useState<keyof typeof DOCUMENTS>('order');

  useEffect(() => {
    api
      .get<PrintableOrder>(`/orders/${id}`)
      .then((response) => setOrder(response.data))
      .catch((reason) => setError(getApiErrorMessage(reason, 'Не вдалося завантажити замовлення')));
  }, [id]);

  useEffect(() => {
    // Браузер пропонує цей заголовок як назву PDF-файлу.
    const previous = document.title;
    document.title = `${DOCUMENTS[kind].title} №${id}`;
    return () => {
      document.title = previous;
    };
  }, [id, kind]);

  if (!order) {
    return <p className="p-8 text-center text-gray-600">{error || 'Завантаження документа...'}</p>;
  }

  const works = order.orderServices.map((line) => ({
    key: line.serviceId,
    name: line.service.name,
    worker: line.worker.user.username,
    total: Number(line.actualCost ?? line.service.standardPrice)
  }));
  const parts = order.orderParts.map((line) => ({
    key: line.partId,
    name: `${line.part.name} (${line.part.article})`,
    quantity: line.quantity,
    price: Number(line.unitPrice),
    total: Number(line.unitPrice) * line.quantity
  }));
  const worksTotal = works.reduce((sum, line) => sum + line.total, 0);
  const partsTotal = parts.reduce((sum, line) => sum + line.total, 0);
  const total = Number(order.totalAmount);
  const paid = order.payments
    .filter((payment) => payment.status === 'completed')
    .reduce((sum, payment) => sum + Number(payment.amount), 0);
  const shopDetails = [SHOP.address, SHOP.phone, SHOP.taxId && `ЄДРПОУ / РНОКПП ${SHOP.taxId}`].filter(Boolean);

  return (
    <div className="print-page mx-auto max-w-[210mm] px-4 py-6">
      <div className="no-print mb-4 flex flex-wrap items-center justify-between gap-3">
        <Button variant="outline" onClick={() => navigate(-1)}>
          <ArrowLeft />
          Назад
        </Button>
        <div className="flex gap-1 rounded-lg bg-gray-200 p-1">
          {(Object.keys(DOCUMENTS) as Array<keyof typeof DOCUMENTS>).map((key) => (
            <button
              key={key}
              onClick={() => setKind(key)}
              aria-pressed={kind === key}
              className={`rounded-md px-3 py-1.5 text-sm ${kind === key ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-600'}`}
            >
              {DOCUMENTS[key].title}
            </button>
          ))}
        </div>
        <Button onClick={() => window.print()}>
          <Printer />
          Друкувати
        </Button>
      </div>

      <article className="print-sheet overflow-x-auto border border-gray-200 bg-white p-6 text-[13px] leading-snug text-black sm:p-10">
        <header className="flex flex-wrap justify-between gap-4 border-b-2 border-black pb-4">
          <div>
            <p className="text-base font-bold">{SHOP.name}</p>
            {shopDetails.map((line) => <p key={line}>{line}</p>)}
          </div>
          <div className="sm:text-right">
            <h1 className="text-xl font-bold">{DOCUMENTS[kind].title} №{order.id}</h1>
            <p>від {formatDate(kind === 'order' ? order.orderDate : new Date())}</p>
          </div>
        </header>

        <section className="grid gap-x-8 gap-y-1 py-4 sm:grid-cols-2">
          <p><b>Замовник:</b> {order.client.user.username}</p>
          <p><b>Автомобіль:</b> {order.vehicle.make} {order.vehicle.model}, {order.vehicle.year}</p>
          <p><b>Телефон:</b> {order.client.user.phone || '—'}</p>
          <p><b>Номерний знак:</b> {order.vehicle.licensePlate}</p>
          <p><b>Час запису:</b> {formatDateTime(order.startTime)}</p>
          <p><b>VIN:</b> {order.vehicle.vin}</p>
          <p />
          <p><b>Пробіг:</b> {order.vehicle.kilometrage ? `${order.vehicle.kilometrage.toLocaleString('uk-UA')} км` : '—'}</p>
        </section>

        <table className="print-table">
          <thead>
            <tr><th className="w-8">№</th><th>Роботи</th><th className="w-44">Виконавець</th><th className="num w-28">Сума, грн</th></tr>
          </thead>
          <tbody>
            {works.map((line, index) => (
              <tr key={line.key}><td>{index + 1}</td><td>{line.name}</td><td>{line.worker}</td><td className="num">{amount(line.total)}</td></tr>
            ))}
            <tr className="font-bold"><td colSpan={3}>Разом за роботи</td><td className="num">{amount(worksTotal)}</td></tr>
          </tbody>
        </table>

        {parts.length > 0 && (
          <table className="print-table mt-4">
            <thead>
              <tr><th className="w-8">№</th><th>Деталі та матеріали</th><th className="num w-20">К-сть</th><th className="num w-24">Ціна, грн</th><th className="num w-28">Сума, грн</th></tr>
            </thead>
            <tbody>
              {parts.map((line, index) => (
                <tr key={line.key}><td>{index + 1}</td><td>{line.name}</td><td className="num">{line.quantity}</td><td className="num">{amount(line.price)}</td><td className="num">{amount(line.total)}</td></tr>
              ))}
              <tr className="font-bold"><td colSpan={4}>Разом за деталі</td><td className="num">{amount(partsTotal)}</td></tr>
            </tbody>
          </table>
        )}

        <section className="ml-auto mt-4 w-full max-w-72 space-y-1">
          <p className="flex justify-between text-base font-bold"><span>Усього</span><span>{amount(total)} грн</span></p>
          <p className="flex justify-between"><span>Сплачено</span><span>{amount(paid)} грн</span></p>
          <p className="flex justify-between"><span>До сплати</span><span>{amount(Math.max(0, total - paid))} грн</span></p>
        </section>

        {order.notes && kind === 'order' && <p className="mt-4"><b>Примітки:</b> {order.notes}</p>}

        <footer className="mt-8 break-inside-avoid">
          <p>{DOCUMENTS[kind].statement}</p>
          <div className="mt-10 grid grid-cols-2 gap-10">
            {['Виконавець', 'Замовник'].map((side) => (
              <p key={side} className="border-t border-black pt-1">{side} (підпис, прізвище)</p>
            ))}
          </div>
        </footer>
      </article>
    </div>
  );
};
