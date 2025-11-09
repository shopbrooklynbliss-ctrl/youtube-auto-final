import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';

/**
 * Helmet: sets standard security headers.
 */
export const applySecurityHeaders = helmet({
  contentSecurityPolicy: false, // disable CSP for now (Next.js handles it)
  crossOriginEmbedderPolicy: false,
});

/**
 * Rate Limiter: prevents abuse of API routes.
 */
export const limiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 30, // 30 requests per minute per IP
  standardHeaders: true,
  legacyHeaders: false,
});

/**
 * Simple Zod validator helper.
 */
export function validateSchema(schema: z.ZodSchema<any>, data: unknown) {
  try {
    return schema.parse(data);
  } catch (e: any) {
    throw new Error('Invalid input: ' + e.errors?.[0]?.message);
  }
}