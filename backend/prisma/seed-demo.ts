import 'dotenv/config';
process.env.TZ = process.env.SHOP_TIMEZONE || 'Europe/Kyiv';

import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { PrismaClient, type OrderStatus, type PaymentMethod } from '@prisma/client';

const prisma = new PrismaClient();

// Вигадані люди й авто для показу власнику СТО. Лише для порожньої бази.
const STAFF = [
  { key: 'admin', name: 'Адміністратор', role: 'Admin' },
  { key: 'manager', name: 'Оксана Гнатюк', role: 'Manager', rate: 180 },
  { key: 'accountant', name: 'Леся Романюк', role: 'Accountant' },
  { key: 'mechanic1', name: 'Андрій Савчук', role: 'Mechanic', rate: 250 },
  { key: 'mechanic2', name: 'Микола Дячук', role: 'Mechanic', rate: 230 },
  { key: 'mechanic3', name: 'Роман Кушнір', role: 'Mechanic', rate: 270 }
] as const;

const SERVICES: Array<[string, number, number]> = [
  ['Заміна мастила та фільтра', 600, 40],
  ['Компʼютерна діагностика', 500, 30],
  ['Діагностика ходової', 400, 30],
  ['Заміна передніх гальмівних колодок', 900, 60],
  ['Заміна гальмівних дисків і колодок', 1600, 100],
  ['Заміна ременя ГРМ', 4200, 240],
  ['Заміна передніх амортизаторів', 2400, 150],
  ['Розвал-сходження', 1100, 60],
  ['Заміна свічок запалювання', 500, 40],
  ['Заміна акумулятора', 250, 20]
];

const PARTS: Array<[string, string, string, number, number, string]> = [
  ['Мастила та рідини', 'OIL-5W30-4', 'Моторне мастило 5W-30, 4 л', 1650, 14, 'Склад Львів'],
  ['Мастила та рідини', 'DOT4-1', 'Гальмівна рідина DOT 4, 1 л', 240, 9, 'Склад Львів'],
  ['Фільтри', 'FLT-OIL-01', 'Фільтр мастила', 280, 22, 'Склад Львів'],
  ['Фільтри', 'FLT-AIR-01', 'Фільтр повітря', 420, 11, 'Склад Львів'],
  ['Гальма', 'BRK-PAD-F', 'Колодки гальмівні передні', 1450, 6, 'Постачальник Київ'],
  ['Гальма', 'BRK-DSC-F', 'Диск гальмівний передній', 1900, 4, 'Постачальник Київ'],
  ['Двигун', 'TIM-KIT-01', 'Комплект ГРМ з помпою', 5200, 2, 'Постачальник Київ'],
  ['Двигун', 'SPK-01', 'Свічка запалювання', 260, 24, 'Склад Львів'],
  ['Підвіска', 'SHK-F-01', 'Амортизатор передній', 2350, 4, 'Постачальник Київ'],
  ['Електрика', 'BAT-60', 'Акумулятор 60 А·год', 3400, 3, 'Склад Львів']
];

const CLIENTS: Array<[string, string, string, string, number, string, number]> = [
  ['Іван Петренко', '+380670000101', 'Volkswagen', 'Passat B8', 2017, 'ВС 1024 ЕК', 148200],
  ['Олена Коваль', '+380670000102', 'Skoda', 'Octavia A7', 2018, 'ВС 3377 ІО', 121500],
  ['Тарас Мельник', '+380670000103', 'Renault', 'Megane', 2015, 'АС 5180 ВТ', 203400],
  ['Наталія Шевчук', '+380670000104', 'Toyota', 'RAV4', 2020, 'ВС 7071 КА', 64800],
  ['Богдан Лисенко', '+380670000105', 'BMW', '320d', 2014, 'АА 9045 МР', 231000],
  ['Юлія Бондар', '+380670000106', 'Hyundai', 'Tucson', 2019, 'ВО 2266 СК', 88900],
  ['Сергій Гончар', '+380670000107', 'Ford', 'Focus', 2013, 'ВС 6412 АН', 187300],
  ['Марія Ткач', '+380670000108', 'Volvo', 'XC60', 2016, 'АТ 4803 ЕВ', 165700]
];

type DemoOrder = {
  day: number;
  time: string;
  client: number;
  mechanic: 1 | 2 | 3;
  box: 0 | 1 | 2;
  services: number[];
  parts?: Array<[number, number]>;
  status: OrderStatus;
  paid?: number | 'full';
  method?: PaymentMethod;
  notes?: string;
};

const ORDERS: DemoOrder[] = [
  { day: -9, time: '09:00', client: 6, mechanic: 1, box: 0, services: [4], parts: [[4, 1], [5, 2]], status: 'completed', paid: 'full', method: 'card' },
  { day: -7, time: '10:00', client: 2, mechanic: 2, box: 1, services: [0, 1], parts: [[0, 1], [2, 1]], status: 'completed', paid: 'full', method: 'cash' },
  { day: -5, time: '09:00', client: 4, mechanic: 3, box: 2, services: [6, 7], parts: [[8, 2]], status: 'completed', paid: 'full', method: 'transfer' },
  { day: -3, time: '13:00', client: 7, mechanic: 1, box: 0, services: [8], parts: [[7, 5]], status: 'completed', paid: 'full', method: 'cash' },
  { day: -2, time: '11:00', client: 5, mechanic: 2, box: 1, services: [9], status: 'canceled', notes: 'Клієнтка перенесла візит' },
  { day: 0, time: '08:30', client: 0, mechanic: 3, box: 2, services: [5], parts: [[6, 1]], status: 'in_progress', paid: 5000, method: 'transfer', notes: 'Зателефонувати, коли знімемо кришку ГРМ' },
  { day: 0, time: '09:00', client: 1, mechanic: 1, box: 0, services: [0, 2], parts: [[0, 1], [2, 1], [3, 1]], status: 'ready_for_delivery' },
  { day: 0, time: '11:00', client: 3, mechanic: 1, box: 0, services: [3], parts: [[4, 1]], status: 'planned' },
  { day: 0, time: '14:30', client: 7, mechanic: 2, box: 1, services: [1], status: 'planned', notes: 'Горить check engine' },
  { day: 1, time: '09:00', client: 5, mechanic: 2, box: 1, services: [9, 1], parts: [[9, 1]], status: 'planned' },
  { day: 1, time: '10:00', client: 2, mechanic: 1, box: 0, services: [7], status: 'planned' },
  { day: 2, time: '09:30', client: 4, mechanic: 3, box: 2, services: [2, 7], status: 'planned' }
];

function at(day: number, time: string) {
  const [hours, minutes] = time.split(':').map(Number);
  const date = new Date();
  date.setDate(date.getDate() + day);
  date.setHours(hours, minutes, 0, 0);
  return date;
}

async function main() {
  if ((await prisma.order.count()) > 0 || (await prisma.user.count()) > 0) {
    throw new Error('База не порожня. Демо-дані додаються лише в порожню базу');
  }

  const password = process.env.DEMO_PASSWORD || crypto.randomBytes(6).toString('hex');
  const passwordHash = await bcrypt.hash(password, 12);
  const workers = new Map<string, number>();

  for (const person of STAFF) {
    const user = await prisma.user.create({
      data: {
        username: person.name,
        email: `${person.key}@demo.local`,
        passwordHash,
        role: person.role,
        ...('rate' in person
          ? { worker: { create: { position: person.role, hourlyRate: person.rate } } }
          : {})
      },
      include: { worker: true }
    });
    if (user.worker) workers.set(person.key, user.worker.id);
  }

  const services = [];
  for (const [name, standardPrice, durationMinutes] of SERVICES) {
    services.push(await prisma.service.create({ data: { name, standardPrice, durationMinutes } }));
  }

  const parts = [];
  for (const [category, article, name, basePrice, stockQuantity, supplier] of PARTS) {
    parts.push(
      await prisma.part.create({
        data: {
          article,
          name,
          basePrice,
          stockQuantity,
          supplier,
          category: { connectOrCreate: { where: { name: category }, create: { name: category } } }
        }
      })
    );
  }

  const boxes = [];
  for (const boxNumber of ['1', '2', '3']) {
    boxes.push(await prisma.box.create({ data: { boxNumber, status: 'free', capacity: 1 } }));
  }

  const clients = [];
  for (const [index, [name, phone, make, model, year, licensePlate, kilometrage]] of CLIENTS.entries()) {
    const user = await prisma.user.create({
      data: {
        username: name,
        email: `client${index + 1}@demo.local`,
        passwordHash,
        phone,
        role: 'Client',
        client: {
          create: {
            vehicles: {
              create: {
                make,
                model,
                year,
                licensePlate,
                kilometrage,
                vin: `DEMO0000000000${String(index + 1).padStart(3, '0')}`
              }
            }
          }
        }
      },
      include: { client: { include: { vehicles: true } } }
    });
    clients.push(user.client!);
  }

  for (const demo of ORDERS) {
    const client = clients[demo.client];
    const done = demo.status === 'completed' || demo.status === 'ready_for_delivery';
    const startTime = at(demo.day, demo.time);

    // Скасовуємо окремим кроком, щоб деталі повернулись на склад так само, як у роботі.
    const order = await prisma.order.create({
      data: {
        clientId: client.id,
        vehicleId: client.vehicles[0].id,
        boxId: boxes[demo.box].id,
        orderDate: new Date(Math.min(startTime.getTime() - 86_400_000, Date.now())),
        startTime,
        status: demo.status === 'canceled' ? 'planned' : demo.status,
        notes: demo.notes
      }
    });

    for (const index of demo.services) {
      await prisma.orderService.create({
        data: {
          orderId: order.id,
          serviceId: services[index].id,
          workerId: workers.get(`mechanic${demo.mechanic}`)!,
          actualDurationMinutes: services[index].durationMinutes,
          actualCost: done ? services[index].standardPrice : null
        }
      });
    }

    for (const [index, quantity] of demo.parts ?? []) {
      await prisma.orderPart.create({
        data: {
          orderId: order.id,
          partId: parts[index].id,
          quantity,
          unitPrice: parts[index].basePrice
        }
      });
    }

    if (demo.status === 'canceled') {
      await prisma.order.update({ where: { id: order.id }, data: { status: 'canceled' } });
    }

    if (demo.paid) {
      const { totalAmount } = await prisma.order.findUniqueOrThrow({ where: { id: order.id } });
      await prisma.payment.create({
        data: {
          orderId: order.id,
          amount: demo.paid === 'full' ? totalAmount : demo.paid,
          paymentMethod: demo.method ?? 'cash',
          paymentDate: startTime,
          status: 'completed'
        }
      });
    }
  }

  console.log('Демо-дані додано. Входи:');
  for (const person of STAFF) console.log(`  ${person.key}@demo.local — ${person.name}`);
  console.log('  client1@demo.local … client8@demo.local — клієнти');
  console.log(`Пароль для всіх: ${password}`);
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (e) => {
    console.error(e.message);
    await prisma.$disconnect();
    process.exit(1);
  });
