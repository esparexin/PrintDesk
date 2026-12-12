import { Router } from 'express';
import { AUTH_ROUTES } from '@printdesk/contracts';
import { createAuthController } from '../controllers/auth.controller.js';
import { createRequireAuthMiddleware, createRequireCsrfMiddleware } from '../middleware/auth.js';
import { createRateLimiter } from '../middleware/rateLimit.js';
import type { AuthService } from '../services/auth.service.js';

/**
 * Mounts centralized email OTP and session lifecycle routes.
 */
export function createAuthRouter(authService: AuthService): Router {
  const router = Router();
  const controller = createAuthController(authService);
  const requireAuth = createRequireAuthMiddleware(authService);
  const requireCsrf = createRequireCsrfMiddleware(authService);

  const otpRequestLimiter = createRateLimiter({
    keyPrefix: 'otp-request',
    windowMs: 60_000,
    maxRequests: 5,
  });

  const otpVerifyLimiter = createRateLimiter({
    keyPrefix: 'otp-verify',
    windowMs: 60_000,
    maxRequests: 10,
  });

  router.post(AUTH_ROUTES.requestOtp, otpRequestLimiter, controller.requestOtp);
  router.post(AUTH_ROUTES.verifyOtp, otpVerifyLimiter, controller.verifyOtp);
  router.get(AUTH_ROUTES.me, controller.getMe);
  router.post(AUTH_ROUTES.selectShop, requireAuth, requireCsrf, controller.selectShop);
  router.post(AUTH_ROUTES.logout, requireAuth, requireCsrf, controller.logout);

  return router;
}
