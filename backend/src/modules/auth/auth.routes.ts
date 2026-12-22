import { Router } from 'express';
import { AuthController } from './auth.controller';
import { validate } from '../../middleware/validate.middleware';
import { changePasswordSchema, loginSchema, registerSchema, updateProfileSchema } from './auth.validation';
import { authenticateJWT } from '../../middleware/auth.middleware';
import { loginLimiter, registerLimiter } from '../../middleware/rate-limit.middleware';

const router = Router();
const controller = new AuthController();

router.post('/register', registerLimiter, validate(registerSchema), controller.register);
router.post('/login', loginLimiter, validate(loginSchema), controller.login);
router.get('/me', authenticateJWT, controller.me);
router.put('/me', authenticateJWT, validate(updateProfileSchema), controller.updateMe);

router.post(
  '/change-password',
  authenticateJWT,
  loginLimiter,
  validate(changePasswordSchema),
  controller.changePassword
);

export default router;
