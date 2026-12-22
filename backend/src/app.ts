// Першим: тут задається часовий пояс СТО.
import './config/env';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';

import authRoutes from './modules/auth/auth.routes';
import userRoutes from './modules/user/user.routes';
import vehicleRoutes from './modules/vehicle/vehicle.routes';
import boxRoutes from './modules/box/box.routes';
import serviceRoutes from './modules/service/service.routes';
import partRoutes from './modules/part/part.routes';
import partCategoryRoutes from './modules/part-category/part-category.routes';
import partFieldRoutes from './modules/part-field/part-field.routes';
import orderRoutes from './modules/order/order.routes';
import paymentRoutes from './modules/payment/payment.routes';
import analyticsRoutes from './modules/analytics/analytics.routes';
import workerRoutes from './modules/worker/worker.routes';
import dataImportRoutes from './modules/data-import/data-import.routes';
import { errorMiddleware } from './middleware/error.middleware';

export const app = express();

// За проксі Render справжня IP-адреса клієнта — у X-Forwarded-For.
app.set('trust proxy', 1);

app.use(helmet());
app.use(cors());
if (process.env.NODE_ENV !== 'test') {
  app.use(morgan('dev'));
}
app.use(express.json());

app.get('/', (req, res) => {
  res.json({ 
    message: '✅ Автосервіс Backend працює!',
    status: 'ok'
  });
});

// Підключення роутів
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/vehicles', vehicleRoutes);
app.use('/api/boxes', boxRoutes);
app.use('/api/services', serviceRoutes);
app.use('/api/parts', partRoutes);
app.use('/api/part-categories', partCategoryRoutes);
app.use('/api/part-fields', partFieldRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/payments', paymentRoutes);
app.use('/api/analytics', analyticsRoutes);
app.use('/api/workers', workerRoutes);
app.use('/api/data-import', dataImportRoutes);
app.use(errorMiddleware);
