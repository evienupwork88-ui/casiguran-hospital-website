import assert from "node:assert/strict";
import { test } from "node:test";
import type { Request, Response } from "express";

process.env.SUPABASE_URL = "http://127.0.0.1:54321";
process.env.SUPABASE_SERVICE_ROLE_KEY = "test-service-role-key";
process.env.SESSION_SECRET = "test-session-secret";

async function assertEditorDeniedByRoute(method: string, path: string) {
  const { default: router } = await import("../src/routes/admin/medical-activities.routes");
  const routeLayer = router.stack.find((layer) =>
    layer.route?.path === path && layer.route.methods[method],
  );
  assert.ok(routeLayer, `Expected ${method} ${path} route`);

  const roleGuard = routeLayer.route.stack
    .map((layer) => layer.handle)
    .find((handler) => handler.toString().includes("allowedRoles.includes(req.user.role)"));
  assert.ok(roleGuard, `Expected an explicit role guard on ${method} ${path}`);

  let adminError: unknown;
  roleGuard({ user: { role: "admin" } } as Request, {} as Response, (error) => { adminError = error; });
  assert.equal(adminError, undefined, `Admin should access ${method} ${path}`);

  let editorError: unknown;
  roleGuard({ user: { role: "editor" } } as Request, {} as Response, (error) => { editorError = error; });
  assert.equal((editorError as { statusCode?: number } | undefined)?.statusCode, 403, `Editor should be denied ${method} ${path}`);
}

test("patient export is admin-only while editors retain other Medical Activities access", async () => {
  await assertEditorDeniedByRoute("get", "/registrations/export.csv");
});

test("activity deletion is admin-only", async () => {
  await assertEditorDeniedByRoute("delete", "/:id");
});

test("editors retain registration viewing and approval access", async () => {
  const { default: router } = await import("../src/routes/admin/medical-activities.routes");
  const globalRoleGuard = router.stack
    .map((layer) => layer.handle)
    .find((handler) => handler.toString().includes("allowedRoles.includes(req.user.role)"));
  assert.ok(globalRoleGuard, "Expected the existing Admin/Editor router guard");

  let editorError: unknown;
  globalRoleGuard({ user: { role: "editor" } } as Request, {} as Response, (error) => { editorError = error; });
  assert.equal(editorError, undefined, "Editor should pass the existing router role guard");

  for (const [method, path] of [
    ["get", "/registrations"],
    ["post", "/registrations/:id/approve"],
  ]) {
    const routeLayer = router.stack.find((layer) =>
      layer.route?.path === path && layer.route.methods[method],
    );
    assert.ok(routeLayer, `Expected ${method} ${path} route`);
    assert.equal(
      routeLayer.route.stack.some((layer) => layer.handle.toString().includes("allowedRoles.includes(req.user.role)")),
      false,
      `${method} ${path} should not add an Admin-only role guard`,
    );
  }
});

test("only admins may see Medical Activities export and delete controls", async () => {
  const adminPermissions = await import("../../frontend/src/lib/admin-permissions");
  assert.equal(typeof adminPermissions.canManageMedicalActivityData, "function");
  assert.equal(adminPermissions.canManageMedicalActivityData("admin"), true);
  assert.equal(adminPermissions.canManageMedicalActivityData("editor"), false);
});
