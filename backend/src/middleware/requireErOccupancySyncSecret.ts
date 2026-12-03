import { timingSafeEqual } from "node:crypto";
import type { Request, Response, NextFunction } from "express";
import { env } from "../config/env";
import { AppError } from "../utils/AppError";

export function requireErOccupancySyncSecret(req: Request, _res: Response, next: NextFunction): void {
  const expected = env.erOccupancySyncSecret;
  if (!expected) {
    next(new AppError(503, "ER occupancy sync is not configured.", "ER_OCCUPANCY_SYNC_UNAVAILABLE"));
    return;
  }

  const authorization = req.get("authorization") ?? "";
  const match = authorization.match(/^Bearer ([^\s]+)$/);
  const provided = match?.[1] ?? "";
  const expectedBuffer = Buffer.from(expected);
  const providedBuffer = Buffer.from(provided);
  const isValid = providedBuffer.length === expectedBuffer.length
    && timingSafeEqual(providedBuffer, expectedBuffer);
  if (!isValid) {
    next(new AppError(401, "Not authorized.", "ER_OCCUPANCY_SYNC_UNAUTHORIZED"));
    return;
  }

  next();
}
