import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { test } from "node:test";
import type { Request, Response } from "express";

process.env.SUPABASE_URL = "http://127.0.0.1:54321";
process.env.SUPABASE_SERVICE_ROLE_KEY = "test-service-role-key";
process.env.SESSION_SECRET = "test-session-secret";

let resolveAuditWrite: ((audit: Record<string, unknown>) => void) | undefined;
globalThis.fetch = async (_input, init) => {
  if (typeof init?.body === "string") {
    resolveAuditWrite?.(JSON.parse(init.body) as Record<string, unknown>);
  }
  return new Response(null, { status: 201 });
};

async function captureAudit(path: string, statusCode: number) {
  const { auditRequest } = await import("../src/middleware/auditRequest");
  let timeout: ReturnType<typeof setTimeout>;
  const auditPromise = new Promise<Record<string, unknown> | undefined>((resolve) => {
    resolveAuditWrite = (audit) => {
      clearTimeout(timeout);
      resolve(audit);
    };
    timeout = setTimeout(() => resolve(undefined), 250);
  });
  const req = {
    method: "GET",
    originalUrl: path,
    user: { id: "fake-admin-id", email: "admin@example.invalid" },
    ip: "127.0.0.1",
    socket: { remoteAddress: "127.0.0.1" },
    get: () => "test-agent",
  } as unknown as Request;
  const res = Object.assign(new EventEmitter(), { statusCode }) as Response;

  auditRequest(req, res, () => undefined);
  res.emit("finish");
  const audit = await auditPromise;
  resolveAuditWrite = undefined;
  assert.ok(audit, `Expected an audit write for ${path}`);
  return audit;
}

test("registration viewing is audited without query or search terms", async () => {
  const audit = await captureAudit(
    "/API/Admin/Medical-Activities/Registrations/?search=private-search-term",
    200,
  );

  assert.equal(audit.event_type, "admin_action");
  assert.equal(audit.action, "medical-activities.registrations.view");
  assert.equal(audit.method, "GET");
  assert.equal(audit.route, "/api/admin/medical-activities/registrations");
  assert.equal(audit.actor_id, "fake-admin-id");
  assert.equal(audit.actor_email, "admin@example.invalid");
  assert.equal(audit.status_code, 200);
  assert.equal(JSON.stringify(audit).includes("private-search-term"), false);
});

test("registration export is audited across case and trailing-slash variants", async () => {
  const audit = await captureAudit(
    "/API/ADMIN/Medical-Activities/Registrations/EXPORT.CSV/?search=private-search-term",
    200,
  );

  assert.equal(audit.event_type, "admin_action");
  assert.equal(audit.action, "medical-activities.registrations.export");
  assert.equal(audit.method, "GET");
  assert.equal(audit.route, "/api/admin/medical-activities/registrations/export.csv");
  assert.equal(audit.status_code, 200);
  assert.equal(JSON.stringify(audit).includes("private-search-term"), false);
});

test("denied registration requests remain access_denied audit events", async () => {
  const audit = await captureAudit(
    "/API/Admin/Medical-Activities/Registrations/Export.CSV/?search=private-search-term",
    403,
  );

  assert.equal(audit.event_type, "access_denied");
  assert.equal(audit.action, "admin_access_denied");
  assert.equal(audit.status_code, 403);
  assert.equal(JSON.stringify(audit).includes("private-search-term"), false);
});
