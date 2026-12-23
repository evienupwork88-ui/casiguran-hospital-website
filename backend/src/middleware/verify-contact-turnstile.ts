import type { NextFunction, Request, Response } from "express";
import { env } from "../config/env";
import { AppError } from "../utils/AppError";

type TurnstileResponse = {
  success?: unknown;
  hostname?: unknown;
  action?: unknown;
};

type TurnstileVerifierOptions = {
  action: string;
  secretKey: string;
  isProduction: boolean;
  allowedHostnames: ReadonlySet<string>;
  logLabel: string;
  skipWithoutSecretOutsideProduction?: boolean;
  fetcher?: typeof fetch;
};

const allowedHostnames = new Set(
  env.corsAllowedOrigins.flatMap((origin) => {
    try {
      return [new URL(origin).hostname.toLowerCase()];
    } catch {
      return [];
    }
  }),
);

export function createTurnstileVerifier(options: TurnstileVerifierOptions) {
  return async function verifyTurnstile(req: Request, _res: Response, next: NextFunction): Promise<void> {
    if (!options.secretKey) {
      if (options.skipWithoutSecretOutsideProduction && !options.isProduction) {
        next();
        return;
      }

      next(new AppError(503, "Security verification is not configured. Please try again later.", "TURNSTILE_NOT_CONFIGURED"));
      return;
    }

    const token = req.body?.turnstileToken;
    if (typeof token !== "string" || !token.trim()) {
      next(new AppError(400, "Please complete the security check and try again.", "TURNSTILE_REJECTED"));
      return;
    }

    try {
      const body = new URLSearchParams({
        secret: options.secretKey,
        response: token,
      });
      const response = await (options.fetcher ?? fetch)("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body,
        signal: AbortSignal.timeout(5000),
      });

      if (!response.ok) {
        console.error(`[${options.logLabel}] verification endpoint returned HTTP ${response.status}`);
        throw new AppError(503, "Security verification is temporarily unavailable. Please try again.", "TURNSTILE_UNAVAILABLE");
      }

      const result = await response.json() as TurnstileResponse;
      if (
        result.success !== true
        || result.action !== options.action
        || typeof result.hostname !== "string"
        || !options.allowedHostnames.has(result.hostname.toLowerCase())
      ) {
        next(new AppError(400, "Please complete the security check and try again.", "TURNSTILE_REJECTED"));
        return;
      }

      next();
    } catch (error) {
      if (error instanceof AppError) {
        next(error);
        return;
      }
      console.error(`[${options.logLabel}] verification request failed:`, error instanceof Error ? error.name : "Unknown error");
      next(new AppError(503, "Security verification is temporarily unavailable. Please try again.", "TURNSTILE_UNAVAILABLE"));
    }
  };
}

const sharedVerifierOptions = {
  secretKey: env.turnstileSecretKey,
  isProduction: env.isProduction,
  allowedHostnames,
};

export const verifyContactTurnstile = createTurnstileVerifier({
  ...sharedVerifierOptions,
  action: "contact_inquiry",
  logLabel: "contact turnstile",
});

export const verifyMedicalRegistrationTurnstile = createTurnstileVerifier({
  ...sharedVerifierOptions,
  action: "medical_registration",
  logLabel: "medical registration turnstile",
  skipWithoutSecretOutsideProduction: true,
});
