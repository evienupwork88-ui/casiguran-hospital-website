import type { NextFunction, Request, Response } from "express";
import { createAuditLog } from "../services/audit-logs.service";

const authActions: Record<string, string> = {
  "/api/auth/login": "login",
  "/api/auth/logout": "logout",
  "/api/auth/forgot-password": "password_reset_requested",
  "/api/auth/reset-password": "password_reset_completed",
  "/api/auth/mfa/setup": "mfa_setup_started",
  "/api/auth/mfa/setup/complete": "mfa_setup_completed",
  "/api/auth/mfa/verify": "mfa_verified",
};

export function getAuditDetails(req: Request, statusCode: number) {
  const method = req.method.toUpperCase();
  const route = req.originalUrl.split("?")[0].slice(0, 500);
  const normalizedRoute = route.toLowerCase().replace(/\/+$/, "") || "/";
  const authAction = method === "POST" ? authActions[normalizedRoute] : undefined;
  const isAdminRoute = normalizedRoute.startsWith("/api/admin/");
  const isMutation = ["POST", "PUT", "PATCH", "DELETE"].includes(method);

  if (authAction) {
    const action = normalizedRoute === "/api/auth/login"
      ? statusCode >= 400 ? "login_failed" : "password_verified"
      : normalizedRoute === "/api/auth/mfa/verify"
        ? statusCode >= 400 ? "mfa_verification_failed" : "login_completed"
        : statusCode >= 400 ? `${authAction}_failed` : authAction;
    return {
      eventType: "auth_event" as const,
      action,
      method,
      route: normalizedRoute,
    };
  }

  if (!isAdminRoute) return null;

  if (method === "POST" && /^\/api\/admin\/users\/[^/]+\/reset-mfa$/.test(normalizedRoute)) {
    return {
      eventType: statusCode === 401 || statusCode === 403 ? "access_denied" as const : "admin_action" as const,
      action: statusCode >= 400 ? "users.mfa_reset_failed" : "users.mfa_reset",
      method,
      route: normalizedRoute,
    };
  }

  if (statusCode === 401 || statusCode === 403) {
    return { eventType: "access_denied" as const, action: "admin_access_denied", method, route };
  }

  if (method === "GET") {
    if (normalizedRoute === "/api/admin/medical-activities/registrations") {
      return {
        eventType: "admin_action" as const,
        action: "medical-activities.registrations.view",
        method,
        route: "/api/admin/medical-activities/registrations",
      };
    }

    if (normalizedRoute === "/api/admin/medical-activities/registrations/export.csv") {
      return {
        eventType: "admin_action" as const,
        action: "medical-activities.registrations.export",
        method,
        route: "/api/admin/medical-activities/registrations/export.csv",
      };
    }
  }

  if (isMutation) {
    const operation = method === "POST" ? "create" : method === "DELETE" ? "delete" : "update";
    const resource = route.split("/")[3] || "unknown";
    return {
      eventType: "admin_action" as const,
      action: statusCode >= 400 ? `${resource}.${operation}_failed` : `${resource}.${operation}`,
      method,
      route,
    };
  }

  return null;
}

export function auditRequest(req: Request, res: Response, next: NextFunction) {
  res.on("finish", () => {
    const details = getAuditDetails(req, res.statusCode);
    if (!details) return;

    void createAuditLog({
      ...details,
      actorId: req.user?.id ?? null,
      actorEmail: req.user?.email ?? null,
      statusCode: res.statusCode,
      ipAddress: (req.ip ?? req.socket.remoteAddress)?.slice(0, 64) ?? null,
      userAgent: req.get("user-agent")?.slice(0, 500) ?? null,
    }).catch((error: unknown) => {
      console.error("[audit log write failed]", error);
    });
  });

  next();
}
