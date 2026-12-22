import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';

// Тести стирають дані, тому працюють лише з окремою базою.
const testDatabase = process.env.TEST_DATABASE_URL;
if (!testDatabase || !/test/i.test(new URL(testDatabase).pathname)) {
  throw new Error('Задай TEST_DATABASE_URL: окрему базу, у назві якої є «test»');
}

process.env.DATABASE_URL = testDatabase;
process.env.JWT_SECRET = 'only-for-automated-tests';
process.env.NODE_ENV = 'test';
process.env.SHOP_TIMEZONE = 'Europe/Kyiv';

type Reply = { status: number; body: any };
type Call = (method: string, path: string, body?: unknown) => Promise<Reply>;

let server: Server;
let baseUrl = '';
let prisma: any;
let admin: Call;
let manager: Call;
let mechanic: Call;
let client: Call;
let otherClient: Call;

const ids = { oil: 0, pads: 0, part: 0, box: 0, mechanic1: 0, mechanic2: 0, vehicle: 0, clientId: 0 };
const PASSWORD = 'test-password';

const as = (token?: string): Call => async (method, path, body) => {
  const response = await fetch(`${baseUrl}/api${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    },
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  return { status: response.status, body: await response.json() };
};

const signIn = async (email: string, password = PASSWORD) => {
  const reply = await as()('POST', '/auth/login', { email, password });
  assert.equal(reply.status, 200, reply.body.message);
  return as(reply.body.token);
};

/** Кожен тест бере свій день, щоб записи не заважали одне одному. */
let dayOffset = 2;
const nextDay = () => {
  const date = new Date();
  date.setDate(date.getDate() + dayOffset++);
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
};

const book = (call: Call, startTime: string, extra: Record<string, unknown> = {}) =>
  call('POST', '/orders', {
    vehicleId: ids.vehicle,
    startTime,
    services: [{ serviceId: ids.oil, workerId: ids.mechanic1 }],
    ...extra
  });

const stock = async () =>
  (await prisma.part.findUniqueOrThrow({ where: { id: ids.part } })).stockQuantity;

before(async () => {
  const { app } = await import('../src/app');
  ({ prisma } = await import('../src/config/db'));
  const { default: bcrypt } = await import('bcryptjs');

  await prisma.$executeRawUnsafe(
    'TRUNCATE "Payment","OrderPart","OrderService","Order","Vehicle","PartCustomField","PartCategoryField","Part","PartCategory","Service","Box","Worker","Client","User" RESTART IDENTITY CASCADE'
  );
  await prisma.user.create({
    data: {
      username: 'Адмін',
      email: 'admin@example.com',
      role: 'Admin',
      passwordHash: await bcrypt.hash(PASSWORD, 4)
    }
  });

  await new Promise<void>((resolve) => {
    server = app.listen(0, resolve);
  });
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

  admin = await signIn('admin@example.com');
  for (const [email, role] of [
    ['manager', 'Manager'],
    ['mechanic1', 'Mechanic'],
    ['mechanic2', 'Mechanic']
  ]) {
    const reply = await admin('POST', '/users/admin/users', {
      username: 'Працівник',
      email: `${email}@example.com`,
      password: PASSWORD,
      role,
      hourlyRate: 200
    });
    assert.equal(reply.status, 200, reply.body.message);
  }

  manager = await signIn('manager@example.com');
  mechanic = await signIn('mechanic1@example.com');
  const mechanics = await manager('GET', '/workers/mechanics');
  [ids.mechanic1, ids.mechanic2] = mechanics.body.map((worker: any) => worker.id);

  ids.box = (await manager('POST', '/boxes', { boxNumber: '1', capacity: 1 })).body.id;
  ids.oil = (await manager('POST', '/services', { name: 'Заміна мастила', standardPrice: 600, durationMinutes: 30 })).body.id;
  ids.pads = (await manager('POST', '/services', { name: 'Заміна колодок', standardPrice: 900, durationMinutes: 60 })).body.id;
  const category = await manager('POST', '/part-categories', { name: 'Мастила' });
  ids.part = (
    await manager('POST', '/parts', {
      categoryId: category.body.id,
      article: 'OIL-1',
      name: 'Мастило 4 л',
      basePrice: 1500,
      stockQuantity: 10,
      supplier: 'Секретний постачальник'
    })
  ).body.id;

  for (const email of ['client@example.com', 'other@example.com']) {
    const reply = await as()('POST', '/auth/register', { username: 'Іван Петренко', email, password: PASSWORD });
    assert.equal(reply.status, 201, reply.body.message);
  }
  client = await signIn('client@example.com');
  otherClient = await signIn('other@example.com');

  const vehicle = await client('POST', '/vehicles', {
    make: 'Volvo', model: 'XC40', year: 2019, vin: 'TESTVIN0001', licensePlate: 'ВС 0001 АА'
  });
  ids.vehicle = vehicle.body.id;
  ids.clientId = vehicle.body.clientId;
});

after(async () => {
  await new Promise((resolve) => server?.close(resolve));
  await prisma?.$disconnect();
});

test('сума враховує роботу за прайсом, коли додають деталь', async () => {
  const order = await book(client, `${nextDay()}T10:00:00`);
  assert.equal(order.status, 201, order.body.message);
  assert.equal(Number(order.body.totalAmount), 600);

  const url = `/orders/${order.body.id}/parts`;
  assert.equal(Number((await manager('POST', url, { partId: ids.part, quantity: 1 })).body.totalAmount), 2100);
  assert.equal(Number((await manager('PATCH', `${url}/${ids.part}`, { quantity: 2 })).body.totalAmount), 3600);
  assert.equal(Number((await manager('DELETE', `${url}/${ids.part}`)).body.totalAmount), 600);
});

test('час запису читається в поясі СТО', async () => {
  const day = nextDay();
  const order = await book(client, `${day}T10:00:00`);
  const shown = new Date(order.body.startTime).toLocaleTimeString('uk-UA', {
    timeZone: 'Europe/Kyiv', hour: '2-digit', minute: '2-digit'
  });
  assert.equal(shown, '10:00');
});

test('бокс зайнятий лише на час роботи', async () => {
  const day = nextDay();
  const second = { services: [{ serviceId: ids.oil, workerId: ids.mechanic2 }] };
  assert.equal((await book(client, `${day}T10:00:00`)).status, 201);
  assert.equal((await book(client, `${day}T10:15:00`, second)).status, 409);
  assert.equal((await book(client, `${day}T10:30:00`, second)).status, 201);

  const boxes = await manager('GET', `/boxes/available?startTime=${day}T10:15:00&durationMinutes=30`);
  assert.equal(boxes.body[0].isAvailable, false);
});

test('бокс на обслуговуванні не пропонується', async () => {
  await manager('PUT', `/boxes/${ids.box}`, { status: 'maintenance' });
  assert.equal((await book(client, `${nextDay()}T10:00:00`)).status, 409);
  await manager('PUT', `/boxes/${ids.box}`, { status: 'free' });
});

test('скасування і видалення повертають деталі рівно один раз', async () => {
  const start = await stock();
  const canceled = (await book(client, `${nextDay()}T10:00:00`, { parts: [{ partId: ids.part, quantity: 3 }] })).body.id;
  assert.equal(await stock(), start - 3);
  assert.equal((await manager('POST', `/orders/${canceled}/cancel`)).status, 200);
  assert.equal(await stock(), start);
  await manager('POST', `/orders/${canceled}/cancel`);
  assert.equal((await manager('DELETE', `/orders/${canceled}`)).status, 200);
  assert.equal(await stock(), start);

  const removed = (await book(client, `${nextDay()}T10:00:00`, { parts: [{ partId: ids.part, quantity: 2 }] })).body.id;
  assert.equal((await manager('DELETE', `/orders/${removed}`)).status, 200);
  assert.equal(await stock(), start);
});

test('скасоване замовлення не можна повернути в роботу', async () => {
  const id = (await book(client, `${nextDay()}T10:00:00`)).body.id;
  await manager('PATCH', `/orders/${id}/status`, { status: 'canceled' });
  assert.equal((await manager('PATCH', `/orders/${id}/status`, { status: 'planned' })).status, 409);
  assert.equal((await manager('POST', `/orders/${id}/close`)).status, 409);
});

test('не можна списати більше, ніж є на складі', async () => {
  const id = (await book(client, `${nextDay()}T10:00:00`)).body.id;
  assert.equal((await manager('POST', `/orders/${id}/parts`, { partId: ids.part, quantity: 999 })).status, 409);
});

test('оплату приймає лише працівник і не більше за залишок', async () => {
  const id = (await book(client, `${nextDay()}T10:00:00`)).body.id;
  const pay = (call: Call, amount: number) =>
    call('POST', `/payments/orders/${id}/pay`, { amount, paymentMethod: 'cash' });

  assert.equal((await pay(client, 600)).status, 403);
  assert.equal((await pay(mechanic, 600)).status, 403);
  assert.equal((await manager('GET', `/orders/${id}`)).body.paymentStatus, 'unpaid');
  assert.equal((await pay(manager, 200)).status, 201);
  assert.equal((await manager('GET', `/orders/${id}`)).body.paymentStatus, 'partially_paid');
  assert.equal((await pay(manager, 500)).status, 409);
  assert.equal((await pay(manager, 400)).status, 201);
  assert.equal((await manager('GET', `/orders/${id}`)).body.paymentStatus, 'paid');
  assert.equal((await manager('DELETE', `/orders/${id}`)).status, 409);
});

test('зміна прайсу не змінює закрите замовлення', async () => {
  const id = (await book(client, `${nextDay()}T10:00:00`)).body.id;
  assert.equal((await manager('POST', `/orders/${id}/close`)).status, 200);
  await manager('PUT', `/services/${ids.oil}`, { standardPrice: 700 });
  const closed = await manager('GET', `/orders/${id}`);
  assert.equal(Number(closed.body.totalAmount), 600);
  assert.equal(Number(closed.body.orderServices[0].actualCost), 600);
  await manager('PUT', `/services/${ids.oil}`, { standardPrice: 600 });
});

test('менеджер переносить замовлення і міняє механіка одним кроком', async () => {
  const day = nextDay();
  const id = (await book(client, `${day}T10:00:00`)).body.id;
  const reply = await manager('PUT', `/orders/${id}`, { startTime: `${day}T12:00:00`, workerId: ids.mechanic2, notes: '' });
  assert.equal(reply.status, 200, reply.body.message);
  assert.equal(reply.body.orderServices[0].worker.id, ids.mechanic2);
});

test('імена українською зберігаються й можуть повторюватись', async () => {
  for (const phone of ['+380670000001', '+380670000002']) {
    const reply = await manager('POST', '/users/clients', { username: 'Олена Коваль', phone });
    assert.equal(reply.status, 201, reply.body.message);
    assert.equal(reply.body.username, 'Олена Коваль');
  }
  const repeated = await manager('POST', '/users/clients', { username: 'Хтось', phone: '+380670000001' });
  assert.equal(repeated.status, 409);
});

test('хеші паролів не виходять назовні', async () => {
  const replies = await Promise.all([
    admin('GET', '/users/admin/users'),
    manager('GET', '/users/clients'),
    admin('POST', '/users/admin/users', { username: 'Новий', email: 'new@example.com', password: PASSWORD, role: 'Client' })
  ]);
  for (const reply of replies) assert.ok(!JSON.stringify(reply.body).includes('passwordHash'));
});

test('клієнт не бачить ставок, контактів механіків і складу', async () => {
  const id = (await book(client, `${nextDay()}T10:00:00`, { parts: [{ partId: ids.part, quantity: 1 }] })).body.id;
  const visible = JSON.stringify([
    (await client('GET', '/workers/mechanics')).body,
    (await client('GET', `/orders/${id}`)).body,
    (await client('GET', '/orders/my')).body
  ]);
  for (const secret of ['hourlyRate', 'mechanic1@example.com', 'Секретний постачальник', 'stockQuantity']) {
    assert.ok(!visible.includes(secret), secret);
  }
  assert.equal((await client('GET', '/parts')).status, 403);
  assert.ok('hourlyRate' in (await manager('GET', '/workers/mechanics')).body[0]);
});

test('клієнт має доступ лише до свого', async () => {
  const id = (await book(client, `${nextDay()}T10:00:00`)).body.id;
  assert.equal((await otherClient('GET', `/orders/${id}`)).status, 403);
  assert.equal((await otherClient('POST', `/orders/${id}/cancel`)).status, 403);
  assert.equal((await client('DELETE', `/orders/${id}`)).status, 403);

  const foreign = await otherClient('POST', '/vehicles', {
    clientId: ids.clientId, make: 'Ford', model: 'Focus', year: 2013, vin: 'TESTVIN0002', licensePlate: 'ВС 0002 АА'
  });
  assert.notEqual(foreign.body.clientId, ids.clientId);
  const moved = await otherClient('PUT', `/vehicles/${foreign.body.id}`, { clientId: ids.clientId, model: 'Fiesta' });
  assert.equal(moved.body.model, 'Fiesta');
  assert.notEqual(moved.body.clientId, ids.clientId);
});

test('реєстрація не дає обрати роль', async () => {
  const reply = await as()('POST', '/auth/register', {
    username: 'Хитрун', email: 'sly@example.com', password: PASSWORD, role: 'Admin'
  });
  assert.equal(reply.body.user.role, 'Client');
});

test('пароль змінюють адмін і сам користувач', async () => {
  const users = (await admin('GET', '/users/admin/users')).body;
  const user = users.find((item: any) => item.email === 'mechanic2@example.com');
  assert.equal((await admin('PUT', `/users/admin/users/${user.id}`, { password: 'second-password' })).status, 200);

  const own = await signIn('mechanic2@example.com', 'second-password');
  const change = (currentPassword: string) =>
    own('POST', '/auth/change-password', { currentPassword, newPassword: 'third-password' });
  assert.equal((await change('wrong')).status, 400);
  assert.equal((await change('second-password')).status, 200);
  await signIn('mechanic2@example.com', 'third-password');
});

test('скасовані замовлення не потрапляють у дохід', async () => {
  const before = Number((await manager('GET', '/analytics/dashboard?dateFrom=2020-01-01&dateTo=2099-01-01')).body.summary.totalRevenue);
  const id = (await book(client, `${nextDay()}T10:00:00`)).body.id;
  await manager('POST', `/orders/${id}/cancel`);
  const afterCancel = Number((await manager('GET', '/analytics/dashboard?dateFrom=2020-01-01&dateTo=2099-01-01')).body.summary.totalRevenue);
  assert.equal(afterCancel, before);
});

test('після десяти невдалих входів вхід блокується', async () => {
  const attempt = () => as()('POST', '/auth/login', { email: 'admin@example.com', password: 'wrong' });
  const statuses = [];
  for (let index = 0; index < 11; index += 1) statuses.push((await attempt()).status);
  assert.equal(statuses[0], 401);
  assert.equal(statuses.at(-1), 429);
});
