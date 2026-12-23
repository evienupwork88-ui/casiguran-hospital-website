import assert from "node:assert/strict";
import { test } from "node:test";
import type { NextFunction, Request, Response } from "express";
import type { createTurnstileVerifier } from "../src/middleware/verify-contact-turnstile";

process.env.SUPABASE_URL = "http://127.0.0.1:54321";
process.env.SUPABASE_SERVICE_ROLE_KEY = "test-service-role-key";
process.env.SESSION_SECRET = "test-session-secret";

const baseOptions = {
  action: "medical_registration",
  secretKey: "test-secret",
  isProduction: true,
  allowedHostnames: new Set(["hospital.example"]),
  logLabel: "test turnstile",
};

async function runVerifier(
  verifier: ReturnType<typeof createTurnstileVerifier>,
  token?: string,
): Promise<unknown> {
  let nextError: unknown;
  await verifier(
    { body: token === undefined ? {} : { turnstileToken: token } } as Request,
    {} as Response,
    ((error?: unknown) => { nextError = error; }) as NextFunction,
  );
  return nextError;
}

async function assertAppError(error: unknown, statusCode: number, code: string): Promise<void> {
  const { AppError } = await import("../src/utils/AppError");
  assert.ok(error instanceof AppError);
  assert.equal(error.statusCode, statusCode);
  assert.equal(error.code, code);
}

function response(result: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(result), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

test("Turnstile verifier accepts a matching action and hostname", async () => {
  const { createTurnstileVerifier } = await import("../src/middleware/verify-contact-turnstile");
  let submittedToken = "";
  const verifier = createTurnstileVerifier({
    ...baseOptions,
    fetcher: async (_input, init) => {
      submittedToken = new URLSearchParams(String(init?.body)).get("response") ?? "";
      return response({ success: true, action: "medical_registration", hostname: "hospital.example" });
    },
  });

  assert.equal(await runVerifier(verifier, "valid-token"), undefined);
  assert.equal(submittedToken, "valid-token");
});

test("Turnstile verifier rejects failed, wrong-action, and wrong-hostname responses", async (t) => {
  const { createTurnstileVerifier } = await import("../src/middleware/verify-contact-turnstile");
  const invalidResults = [
    { success: false, action: "medical_registration", hostname: "hospital.example" },
    { success: true, action: "contact_inquiry", hostname: "hospital.example" },
    { success: true, action: "medical_registration", hostname: "attacker.example" },
  ];

  for (const result of invalidResults) {
    await t.test(JSON.stringify(result), async () => {
      const verifier = createTurnstileVerifier({
        ...baseOptions,
        fetcher: async () => response(result),
      });
      const error = await runVerifier(verifier, "valid-token");
      await assertAppError(error, 400, "TURNSTILE_REJECTED");
    });
  }
});

test("Turnstile verifier returns unavailable when Cloudflare responds with an HTTP error", async () => {
  const { createTurnstileVerifier } = await import("../src/middleware/verify-contact-turnstile");
  const verifier = createTurnstileVerifier({
    ...baseOptions,
    fetcher: async () => response({}, 502),
  });

  const error = await runVerifier(verifier, "valid-token");
  await assertAppError(error, 503, "TURNSTILE_UNAVAILABLE");
});

test("Turnstile verifier rejects missing active tokens", async () => {
  const { createTurnstileVerifier } = await import("../src/middleware/verify-contact-turnstile");
  let requestCount = 0;
  const verifier = createTurnstileVerifier({
    ...baseOptions,
    fetcher: async () => {
      requestCount += 1;
      return response({ success: true, action: "medical_registration", hostname: "hospital.example" });
    },
  });

  const error = await runVerifier(verifier);
  await assertAppError(error, 400, "TURNSTILE_REJECTED");
  assert.equal(requestCount, 0);
});

test("Turnstile verifier fails closed in production and skips unconfigured development", async () => {
  const { createTurnstileVerifier } = await import("../src/middleware/verify-contact-turnstile");
  let requestCount = 0;
  const fetcher = async () => {
    requestCount += 1;
    return response({ success: true, action: "medical_registration", hostname: "hospital.example" });
  };

  const productionVerifier = createTurnstileVerifier({
    ...baseOptions,
    secretKey: "",
    isProduction: true,
    skipWithoutSecretOutsideProduction: true,
    fetcher,
  });
  const productionError = await runVerifier(productionVerifier);
  await assertAppError(productionError, 503, "TURNSTILE_NOT_CONFIGURED");

  const developmentVerifier = createTurnstileVerifier({
    ...baseOptions,
    secretKey: "",
    isProduction: false,
    skipWithoutSecretOutsideProduction: true,
    fetcher,
  });
  assert.equal(await runVerifier(developmentVerifier), undefined);
  assert.equal(requestCount, 0);
});
