import type { NextFunction, Request, Response } from 'express';

interface RateBucket {
  timestamps: number[];
}

export interface RateLimiterOptions {
  windowMs: number;
  maxRequests: number;
  message?: string;
}

export function createRateLimiter(options: RateLimiterOptions) {
  const buckets = new Map<string, RateBucket>();

  return (req: Request, res: Response, next: NextFunction) => {
    const now = Date.now();
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    const existing = buckets.get(clientIp) ?? { timestamps: [] };
    const windowStart = now - options.windowMs;
    const recent = existing.timestamps.filter((ts) => ts > windowStart);

    if (recent.length >= options.maxRequests) {
      const oldest = recent[0] ?? now;
      const retryAfterSec = Math.max(1, Math.ceil((oldest + options.windowMs - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      res.status(429).json({
        error:
          options.message ??
          'Too many safety checks were requested in a short time. Please wait a few seconds and try again.',
      });
      return;
    }

    recent.push(now);
    buckets.set(clientIp, { timestamps: recent });

    // Opportunistic memory cleanup for stale IP entries
    if (buckets.size > 500) {
      for (const [ip, bucket] of buckets.entries()) {
        if (bucket.timestamps.every((ts) => ts <= windowStart)) {
          buckets.delete(ip);
        }
      }
    }

    next();
  };
}
