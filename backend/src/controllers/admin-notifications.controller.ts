import type { Request, Response } from "express";
import {
  getAdminChangeRequestCount,
  getAdminChangeRequestEmailStatus,
  getUnreadRejectedChangeRequestCount,
  listAdminChangeRequests,
  listRejectedChangeRequestNotifications,
  markAllRejectedChangeRequestsRead,
} from "../services/admin-change-requests.service";
import {
  getAdminNotificationReadThrough,
  markAdminNotificationsRead as markAdminNotificationReadThrough,
} from "../services/admin-notification-read-state.service";
import { getAdminSecurityAlertSummary } from "../services/security-monitoring.service";
import { AppError } from "../utils/AppError";

export async function getAdminNotifications(req: Request, res: Response) {
  if (req.user?.role === "admin") {
    const notificationReadThrough = await getAdminNotificationReadThrough(req.user.id);
    const [pendingRequestCount, unreadPendingRequestCount, changeRequests, securityAlerts, approvalEmailStatus] = await Promise.all([
      getAdminChangeRequestCount(),
      getAdminChangeRequestCount(notificationReadThrough ?? undefined),
      listAdminChangeRequests(5),
      getAdminSecurityAlertSummary(notificationReadThrough),
      getAdminChangeRequestEmailStatus(),
    ]);
    res.status(200).json({
      pendingRequestCount,
      unreadPendingRequestCount,
      notificationReadThrough,
      changeRequests,
      rejectedChangeRequestUnreadCount: 0,
      rejectedChangeRequests: [],
      securityAlertCount: securityAlerts.count,
      unreadSecurityAlertCount: securityAlerts.unreadCount,
      securityAlerts: securityAlerts.items,
      auditArchiveEnabled: securityAlerts.auditArchiveEnabled,
      pendingArchiveCount: securityAlerts.pendingArchiveCount,
      securityAlertEmailEnabled: securityAlerts.securityAlertEmailEnabled,
      pendingEmailCount: securityAlerts.pendingEmailCount,
      approvalEmailEnabled: approvalEmailStatus.enabled,
      pendingApprovalEmailCount: approvalEmailStatus.pendingCount,
    });
    return;
  }

  const [rejectedChangeRequestUnreadCount, rejectedChangeRequests] = req.user
    ? await Promise.all([
      getUnreadRejectedChangeRequestCount(req.user.id),
      listRejectedChangeRequestNotifications(req.user.id, 5),
    ])
    : [0, []];

  res.status(200).json({
    pendingRequestCount: 0,
    unreadPendingRequestCount: 0,
    notificationReadThrough: null,
    changeRequests: [],
    rejectedChangeRequestUnreadCount,
    rejectedChangeRequests,
    securityAlertCount: 0,
    unreadSecurityAlertCount: 0,
    securityAlerts: [],
    auditArchiveEnabled: false,
    pendingArchiveCount: 0,
    securityAlertEmailEnabled: false,
    pendingEmailCount: 0,
    approvalEmailEnabled: false,
    pendingApprovalEmailCount: 0,
  });
}

export async function markAdminNotificationsRead(req: Request, res: Response) {
  if (!req.user) throw new AppError(401, "Not authenticated.", "UNAUTHENTICATED");

  if (req.user.role === "admin") {
    const readThrough = await markAdminNotificationReadThrough(req.user.id);
    res.status(200).json({ message: "Notifications marked as read.", readThrough });
    return;
  }

  await markAllRejectedChangeRequestsRead(req.user.id);
  res.status(200).json({ message: "Notifications marked as read." });
}
