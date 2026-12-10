"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  CircleDollarSign,
  Activity,
  Bell,
  BookOpen,
  ChevronDown,
  Clock3,
  ClipboardList,
  FileText,
  HeartPulse,
  Images,
  LayoutDashboard,
  LogOut,
  Menu,
  Newspaper,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  ShieldCheck,
  Users,
  X,
} from "lucide-react";
import { getAdminNotifications, markAdminNotificationsRead, type AdminNotificationSummary } from "@/lib/api/admin-notifications";
import { ApiRequestError, getMe, logout, refreshSessionActivity, type AuthUser } from "@/lib/api/auth";
import { isAdminOnlyPath } from "@/lib/admin-permissions";
import { approveAndApplyChangeRequest, markRejectedChangeRequestRead, rejectChangeRequest } from "@/lib/api/admin-change-requests";
import { ChangeRequestSummary } from "@/components/admin/change-request-summary";
import { useServerClock } from "@/lib/hooks/use-server-clock";

const patientCareItems = [
  { href: "/admin/opd", label: "OPD page", icon: Activity },
  { href: "/admin/emergency-department", label: "Emergency Department", icon: HeartPulse },
  { href: "/admin/radiology", label: "Radiology page", icon: HeartPulse },
  { href: "/admin/general-medicine", label: "General Medicine", icon: HeartPulse },
  { href: "/admin/obstetrics-and-gynecology", label: "Obstetrics and Gynecology", icon: HeartPulse },
  { href: "/admin/pediatrics", label: "Pediatrics", icon: HeartPulse },
  { href: "/admin/dental", label: "Dental page", icon: HeartPulse },
  { href: "/admin/medical-social-service", label: "Medical Social Service", icon: HeartPulse },
  { href: "/admin/nutrition-and-dietetics", label: "Nutrition and Dietetics", icon: HeartPulse },
  { href: "/admin/pharmacy", label: "Pharmacy", icon: HeartPulse },
  { href: "/admin/pathology-laboratories", label: "Pathology and Laboratories", icon: HeartPulse },
  { href: "/admin/nursing-service", label: "Nursing Service", icon: HeartPulse },
  { href: "/admin/himd", label: "Health Information Management Department", icon: HeartPulse },
  { href: "/admin/billing-claims", label: "Billing and Claims", icon: HeartPulse },
];

const navigation = [
  {
    section: "Overview",
    items: [{ href: "/admin/dashboard", label: "Dashboard", icon: LayoutDashboard }],
  },
  {
    section: "Content",
    items: [
      { href: "/admin/news", label: "News and Updates", icon: Newspaper },
      { href: "/admin/home-gallery", label: "Homepage Gallery", icon: Images },
      { href: "/admin/trainings", label: "Trainings", icon: FileText },
      { href: "/admin/faqs", label: "FAQs", icon: BookOpen },
      { href: "/admin/medical-activities", label: "Medical Activities", icon: ClipboardList },
      {
        label: "Patient Care",
        icon: HeartPulse,
        children: patientCareItems,
      },
      { href: "/admin/rate-fees", label: "Rate & Fees", icon: CircleDollarSign },
      { href: "/admin/documents", label: "Documents", icon: FileText },
      { href: "/admin/key-officials", label: "Key Officials", icon: Users },
      { href: "/admin/pages", label: "Pages", icon: FileText },
    ],
  },
  {
    section: "System",
    items: [
      { href: "/admin/settings", label: "Settings", icon: Settings },
      { href: "/admin/users", label: "Users", icon: Users },
      { href: "/admin/audit-logs", label: "Audit history", icon: ShieldCheck },
    ],
  },
];

function normalizeAdminPathname(pathname: string): string {
  if (pathname === "/admin" || pathname.startsWith("/admin/")) return pathname;
  return pathname.replace(/^\/[^/]+/, "/admin");
}

function getAdminLoginPath(pathname: string): string {
  const adminPathSegment = pathname.split("/").filter(Boolean)[0] || "admin";
  return `/${adminPathSegment}/login`;
}

function isNavigationPathActive(pathname: string, href: string): boolean {
  return pathname === href || (href !== "/admin/dashboard" && pathname.startsWith(`${href}/`));
}

function isPatientCarePath(pathname: string): boolean {
  return patientCareItems.some((item) => isNavigationPathActive(pathname, item.href));
}

type AdminUserMeta = {
  fullName?: string;
  role?: AuthUser["role"];
};

function formatNotificationTime(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleString("en-PH", { timeZone: "Asia/Manila", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

function isAfterReadThrough(createdAt: string, readThrough: string | null): boolean {
  if (!readThrough) return true;
  return new Date(createdAt).getTime() > new Date(readThrough).getTime();
}

export function AdminShell({
  title,
  children,
  user,
  onLogout,
  onNavigationAttempt,
  isLoggingOut = false,
}: {
  title: string;
  children: React.ReactNode;
  user?: AdminUserMeta;
  onLogout?: () => void | Promise<void>;
  onNavigationAttempt?: (href: string) => boolean;
  isLoggingOut?: boolean;
}) {
  const pathname = usePathname();
  const activePathname = normalizeAdminPathname(pathname);
  const router = useRouter();
  const isAuditHistory = isNavigationPathActive(activePathname, "/admin/audit-logs");
  const [currentRole, setCurrentRole] = useState<AdminUserMeta["role"]>(user?.role);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [isCollapsed, setIsCollapsed] = useState(false);
  const { time: serverClockTime, error: clockError, sync: syncServerClock } = useServerClock();
  const [adminNotifications, setAdminNotifications] = useState<AdminNotificationSummary | null>(null);
  const [notificationError, setNotificationError] = useState("");
  const [approvalBusyId, setApprovalBusyId] = useState<string | null>(null);
  const [isNotificationsOpen, setIsNotificationsOpen] = useState(false);
  const [isShellLoggingOut, setIsShellLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState("");
  const logoutInProgressRef = useRef(false);
  const notificationPollingStoppedRef = useRef(false);
  const notificationRefreshVersionRef = useRef(0);
  const [patientCareOpen, setPatientCareOpen] = useState(() => isPatientCarePath(activePathname));
  const mobileMenuTriggerRef = useRef<HTMLButtonElement>(null);
  const mobileMenuRef = useRef<HTMLElement>(null);
  const notificationsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setPatientCareOpen(isPatientCarePath(activePathname));
  }, [activePathname]);

  useEffect(() => {
    if (user?.role) {
      setCurrentRole(user.role);
      return;
    }

    let active = true;
    void getMe().then((currentUser) => {
      if (active) setCurrentRole(currentUser.role);
    }).catch((error: unknown) => {
      console.error("[admin shell role load failed]", error);
    });

    return () => {
      active = false;
    };
  }, [user?.role]);

  const refreshAdminNotifications = useCallback(async () => {
    if (notificationPollingStoppedRef.current) return;
    const requestVersion = ++notificationRefreshVersionRef.current;
    try {
      const notifications = await getAdminNotifications();
      if (requestVersion !== notificationRefreshVersionRef.current) return;
      setAdminNotifications(notifications);
      setNotificationError("");
    } catch (error) {
      if (requestVersion !== notificationRefreshVersionRef.current) return;
      if (error instanceof ApiRequestError && error.status === 401) {
        notificationPollingStoppedRef.current = true;
        setAdminNotifications(null);
        setNotificationError("Your admin session has expired. Redirecting to sign in.");
        router.replace(getAdminLoginPath(pathname));
        return;
      }
      setNotificationError(error instanceof Error ? error.message : "Unable to load notifications.");
    }
  }, [pathname, router]);

  useEffect(() => {
    let active = true;
    let idleTimeoutMs = 15 * 60 * 1000;
    let lastActivityAt = Date.now();
    let lastHeartbeatAt = 0;
    let heartbeatInProgress = false;
    let idleTimer: number;

    function expireSession() {
      if (!active) return;
      notificationPollingStoppedRef.current = true;
      setAdminNotifications(null);
      router.replace(getAdminLoginPath(pathname));
    }

    function scheduleIdleExpiration() {
      window.clearTimeout(idleTimer);
      const remaining = idleTimeoutMs - (Date.now() - lastActivityAt);
      if (remaining <= 0) {
        expireSession();
        return;
      }
      idleTimer = window.setTimeout(expireSession, remaining);
    }

    async function sendActivityHeartbeat() {
      if (heartbeatInProgress || !active) return;
      heartbeatInProgress = true;
      try {
        const configuredIdleMinutes = await refreshSessionActivity();
        if (!active) return;
        idleTimeoutMs = configuredIdleMinutes * 60 * 1000;
        lastHeartbeatAt = Date.now();
        scheduleIdleExpiration();
      } catch (error) {
        if (!active) return;
        if (error instanceof ApiRequestError && error.status === 401) {
          expireSession();
          return;
        }
        setNotificationError(error instanceof Error ? error.message : "Unable to refresh your admin session.");
      } finally {
        heartbeatInProgress = false;
      }
    }

    function recordUserActivity() {
      if (!active || document.visibilityState !== "visible") return;
      const now = Date.now();
      if (now - lastActivityAt >= idleTimeoutMs) {
        expireSession();
        return;
      }
      lastActivityAt = now;
      scheduleIdleExpiration();
      if (now - lastHeartbeatAt >= 30_000) void sendActivityHeartbeat();
    }

    const activityEvents = ["pointerdown", "pointermove", "keydown", "scroll", "touchstart"] as const;
    for (const eventName of activityEvents) {
      window.addEventListener(eventName, recordUserActivity, { passive: true });
    }
    document.addEventListener("visibilitychange", recordUserActivity);
    scheduleIdleExpiration();
    void sendActivityHeartbeat();

    return () => {
      active = false;
      window.clearTimeout(idleTimer);
      for (const eventName of activityEvents) {
        window.removeEventListener(eventName, recordUserActivity);
      }
      document.removeEventListener("visibilitychange", recordUserActivity);
    };
  }, [pathname, router]);

  async function handleApproveChangeRequest(id: string) {
    setApprovalBusyId(id);
    setNotificationError("");
    try {
      await approveAndApplyChangeRequest(id);
      await refreshAdminNotifications();
    } catch (error) {
      setNotificationError(error instanceof Error ? error.message : "Unable to apply the approved change.");
      await refreshAdminNotifications();
    } finally {
      setApprovalBusyId(null);
    }
  }

  async function handleRejectChangeRequest(id: string) {
    const reason = window.prompt("Optional reason for rejecting this change:");
    if (reason === null) return;
    setApprovalBusyId(id);
    setNotificationError("");
    try {
      await rejectChangeRequest(id, reason);
      await refreshAdminNotifications();
    } catch (error) {
      setNotificationError(error instanceof Error ? error.message : "Unable to reject the change request.");
    } finally {
      setApprovalBusyId(null);
    }
  }

  async function handleMarkRejectedRequestRead(id: string) {
    try {
      await markRejectedChangeRequestRead(id);
      await refreshAdminNotifications();
      window.dispatchEvent(new Event("admin-notifications-updated"));
    } catch (error) {
      setNotificationError(error instanceof Error ? error.message : "Unable to update the notification.");
    }
  }

  async function handleMarkAllNotificationsRead() {
    setNotificationError("");
    notificationRefreshVersionRef.current += 1;
    try {
      await markAdminNotificationsRead();
      await refreshAdminNotifications();
    } catch (error) {
      if (error instanceof ApiRequestError && error.status === 401) {
        notificationPollingStoppedRef.current = true;
        setAdminNotifications(null);
        setNotificationError("Your admin session has expired. Redirecting to sign in.");
        router.replace(getAdminLoginPath(pathname));
        return;
      }
      setNotificationError(error instanceof Error ? error.message : "Unable to mark notifications as read.");
    }
  }

  useEffect(() => {
    void refreshAdminNotifications();
    const interval = window.setInterval(() => void refreshAdminNotifications(), 30_000);
    const refreshWhenVisible = () => {
      if (document.visibilityState === "visible") void refreshAdminNotifications();
    };
    document.addEventListener("visibilitychange", refreshWhenVisible);
    window.addEventListener("admin-notifications-updated", refreshWhenVisible);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", refreshWhenVisible);
      window.removeEventListener("admin-notifications-updated", refreshWhenVisible);
    };
  }, [refreshAdminNotifications]);

  useEffect(() => {
    if (!isNotificationsOpen) return;
    function handlePointerDown(event: PointerEvent) {
      if (event.target instanceof Node && !notificationsRef.current?.contains(event.target)) {
        setIsNotificationsOpen(false);
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setIsNotificationsOpen(false);
    }
    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isNotificationsOpen]);

  useEffect(() => {
    if (!mobileOpen) {
      mobileMenuTriggerRef.current?.focus();
      return;
    }

    const menu = mobileMenuRef.current;
    const focusable = menu?.querySelectorAll<HTMLElement>("a[href], button:not([disabled])") ?? [];
    focusable[0]?.focus();

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setMobileOpen(false);
        return;
      }

      if (event.key !== "Tab" || focusable.length === 0) return;

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = "";
    };
  }, [mobileOpen]);

  const totalNotifications =
    (adminNotifications?.unreadPendingRequestCount ?? 0) +
    (adminNotifications?.unreadSecurityAlertCount ?? 0) +
    (adminNotifications?.rejectedChangeRequestUnreadCount ?? 0);

  async function handleLogout() {
    if (logoutInProgressRef.current) return;
    logoutInProgressRef.current = true;
    setLogoutError("");
    if (onLogout) {
      try {
        await onLogout();
      } catch (error) {
        setLogoutError(error instanceof Error ? error.message : "Unable to log out. Please try again.");
      } finally {
        logoutInProgressRef.current = false;
      }
      return;
    }

    setIsShellLoggingOut(true);
    try {
      await logout();
      router.replace("/admin/login");
      router.refresh();
    } catch (error) {
      setLogoutError(error instanceof Error ? error.message : "Unable to log out. Please try again.");
    } finally {
      logoutInProgressRef.current = false;
      setIsShellLoggingOut(false);
    }
  }

  return (
    <div className="admin-theme fixed inset-0 overflow-hidden bg-[#f5f3ff] text-slate-900">
      <div className="flex h-full overflow-hidden">
        <div
          aria-hidden={mobileOpen ? "false" : "true"}
          className={`fixed inset-0 z-40 bg-slate-950/40 transition-opacity duration-200 lg:hidden ${mobileOpen ? "opacity-100" : "pointer-events-none opacity-0"}`}
          onClick={() => setMobileOpen(false)}
        />

        <aside
          ref={mobileMenuRef}
          id="admin-sidebar-navigation"
          aria-label="Admin navigation"
          className={`fixed inset-y-0 left-0 z-50 flex h-dvh flex-col border-r border-violet-400/20 bg-[linear-gradient(180deg,#2e1065_0%,#1f1635_100%)] text-slate-100 shadow-[0_20px_50px_rgba(46,16,101,0.26)] transition-all duration-200 lg:relative ${mobileOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"} ${isCollapsed ? "lg:w-[84px]" : "lg:w-[260px]"} ${isCollapsed ? "w-[84px]" : "w-[260px]"}`}
        >
          <div className="flex shrink-0 items-center justify-between border-b border-violet-400/20 px-3 py-4">
            <div className={`flex items-center gap-3 ${isCollapsed ? "lg:justify-center lg:w-full" : ""}`}>
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-200/15 ring-1 ring-violet-200/30">
                <span className="text-xs font-bold tracking-[0.22em] text-violet-100">CDH</span>
              </div>

              {!isCollapsed && (
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-[0.24em] text-violet-200">CDH CMS</p>
                  <h2 className="mt-1 text-base font-semibold text-white">Admin Console</h2>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => setIsCollapsed((current) => !current)}
              className="hidden h-9 w-9 items-center justify-center rounded-xl border border-violet-300/25 bg-white/5 text-violet-100 transition hover:bg-white/10 lg:inline-flex"
              aria-label={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
              title={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
            >
              {isCollapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
            </button>

            <button
              type="button"
              ref={mobileMenuTriggerRef}
              onClick={() => setMobileOpen((current) => !current)}
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-violet-300/25 bg-white/5 text-violet-100 transition hover:bg-white/10 lg:hidden"
              aria-label="Toggle navigation"
            >
              {mobileOpen ? <X size={18} /> : <Menu size={18} />}
            </button>
          </div>

          <nav className="flex-1 overscroll-contain overflow-y-auto px-3 py-4">
            <div className="space-y-5">
              {navigation.map((group) => {
                const visibleItems = group.items.filter((item) => {
                  if (currentRole === "admin" || !("href" in item)) return true;
                  return !item.href || !isAdminOnlyPath(item.href);
                });
                if (!visibleItems.length) return null;

                return (
                <div key={group.section}>
                  {!isCollapsed && (
                    <p className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-[0.22em] text-violet-200/80">
                      {group.section}
                    </p>
                  )}

                  <div className="space-y-1.5">
                    {visibleItems.map((item) => {
                      const Icon = item.icon;
                      const children = "children" in item ? item.children : undefined;
                      const isPatientCareActive = children?.some((child) => isNavigationPathActive(activePathname, child.href)) ?? false;
                      const isActive = isPatientCareActive || (item.href ? isNavigationPathActive(activePathname, item.href) : false);

                      if (children) {
                        return (
                          <div key={item.label}>
                            <button
                              type="button"
                              onClick={() => {
                                if (isCollapsed) {
                                  setIsCollapsed(false);
                                  setPatientCareOpen(true);
                                  return;
                                }
                                setPatientCareOpen((open) => !open);
                              }}
                              title={isCollapsed ? item.label : undefined}
                              aria-label={isCollapsed ? item.label : undefined}
                              aria-expanded={patientCareOpen}
                              className={[
                                "group flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-medium transition-all duration-200",
                                isCollapsed ? "justify-center px-2.5" : "",
                                isActive
                                  ? "bg-violet-100 text-violet-900 shadow-sm ring-2 ring-[var(--gold-400)]"
                                  : "text-violet-50/85 hover:bg-white/8 hover:text-white",
                              ].join(" ")}
                            >
                              <span
                                className={[
                                  "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-transparent",
                                  isActive ? "bg-violet-700 text-white" : "bg-white/6 text-violet-100 group-hover:bg-white/10",
                                ].join(" ")}
                              >
                                <Icon size={16} />
                              </span>
                              {!isCollapsed ? (
                                <>
                                  <span className="flex-1">{item.label}</span>
                                  <ChevronDown size={16} className={`transition-transform ${patientCareOpen ? "rotate-180" : ""}`} />
                                </>
                              ) : null}
                            </button>
                            {patientCareOpen && !isCollapsed ? (
                              <div className="ml-6 mt-1.5 space-y-1 border-l border-violet-300/25 pl-3">
                                {children.map((child) => {
                                  const ChildIcon = child.icon;
                                  const childActive = isNavigationPathActive(activePathname, child.href);
                                  return (
                                    <Link
                                      key={child.href}
                                      href={child.href}
                                      aria-current={childActive ? "page" : undefined}
                                      onClick={(event) => {
                                        if (onNavigationAttempt?.(child.href)) {
                                          event.preventDefault();
                                          setMobileOpen(false);
                                          return;
                                        }
                                        setMobileOpen(false);
                                      }}
                                      className={[
                                        "flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm transition-colors",
                                        childActive
                                          ? "bg-violet-100/95 font-semibold text-violet-950"
                                          : "text-violet-50/80 hover:bg-white/8 hover:text-white",
                                      ].join(" ")}
                                    >
                                      <ChildIcon size={15} />
                                      <span>{child.label}</span>
                                    </Link>
                                  );
                                })}
                              </div>
                            ) : null}
                          </div>
                        );
                      }
                      if (!item.href) return null;

                      return (
                        <Link
                          key={item.href}
                          href={item.href}
                          aria-current={isActive ? "page" : undefined}
                          onClick={(event) => {
                            if (onNavigationAttempt?.(item.href)) {
                              event.preventDefault();
                              setMobileOpen(false);
                              return;
                            }
                            setMobileOpen(false);
                          }}
                          title={isCollapsed ? item.label : undefined}
                          aria-label={isCollapsed ? item.label : undefined}
                          className={[
                            "group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all duration-200",
                            isCollapsed ? "justify-center px-2.5" : "",
                            isActive
                              ? "bg-violet-100 text-violet-900 shadow-sm ring-2 ring-[var(--gold-400)]"
                              : "text-violet-50/85 hover:bg-white/8 hover:text-white",
                          ].join(" ")}
                        >
                          <span
                            className={[
                              "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-transparent",
                              isActive ? "bg-violet-700 text-white" : "bg-white/6 text-violet-100 group-hover:bg-white/10",
                            ].join(" ")}
                          >
                            <Icon size={16} />
                          </span>

                          {!isCollapsed && <span>{item.label}</span>}
                        </Link>
                      );
                    })}
                  </div>
                </div>
                );
              })}
            </div>
          </nav>

          <div className="shrink-0 border-t border-violet-400/20 px-3 py-4">
            <div className="rounded-[20px] border border-violet-300/20 bg-white/5 p-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]">
              <div className={`flex items-center gap-3 ${isCollapsed ? "justify-center" : ""}`}>
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-violet-200 via-violet-100 to-white text-sm font-bold text-violet-900 shadow-inner">
                  {(user?.fullName ?? "A").charAt(0).toUpperCase()}
                </div>

                {!isCollapsed && (
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-white">{user?.fullName ?? "Admin"}</p>
                    <p className="mt-0.5 text-[10px] font-medium uppercase tracking-[0.16em] text-violet-200">
                      {currentRole === "admin" ? "Administrator" : currentRole === "editor" ? "Editor" : "Staff"}
                    </p>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => void handleLogout()}
                disabled={isLoggingOut || isShellLoggingOut}
                className={`mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-200 to-violet-100 px-3 py-2.5 text-sm font-semibold text-violet-900 shadow-[0_10px_24px_rgba(196,181,253,0.25)] transition hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-60 ${isCollapsed ? "lg:px-2" : ""}`}
              >
                <LogOut size={16} />
                {!isCollapsed && <span>{isLoggingOut || isShellLoggingOut ? "Logging out..." : "Logout"}</span>}
              </button>
              {logoutError && !isCollapsed ? <p role="alert" className="mt-2 text-xs text-red-200">{logoutError}</p> : null}
            </div>
          </div>
        </aside>

        <main className="min-h-0 min-w-0 flex-1 overscroll-contain overflow-y-auto bg-[#f5f3ff]">
          <div className="mx-auto min-w-0 w-full max-w-none px-3 pb-8 pt-4 sm:px-6 sm:pt-5 lg:px-8 lg:pt-6">
            <header className={`relative z-50 rounded-[24px] border border-violet-200 bg-white/90 p-4 shadow-[0_18px_45px_rgba(91,33,182,0.05)] backdrop-blur-sm sm:p-5 ${isAuditHistory ? "mb-5 shrink-0" : "mb-8"}`}>
              <div className="flex items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setMobileOpen((current) => !current)}
                    className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-violet-200 bg-violet-50 text-violet-700 lg:hidden"
                    aria-label="Open sidebar navigation"
                    aria-expanded={mobileOpen}
                    aria-controls="admin-sidebar-navigation"
                  >
                    <Menu size={18} />
                  </button>

                  <button
                    type="button"
                    onClick={() => setIsCollapsed((current) => !current)}
                    className="hidden h-10 w-10 items-center justify-center rounded-xl border border-violet-200 bg-violet-50 text-violet-700 transition hover:bg-violet-100 lg:inline-flex"
                    aria-label={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
                  >
                    {isCollapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
                  </button>

                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-violet-700">Operations</p>
                    <h1 className="mt-1 break-words text-lg font-semibold tracking-[-0.04em] text-slate-900 sm:text-2xl">{title}</h1>
                  </div>
                </div>

                <div className="flex items-center gap-2 sm:gap-3">
                  <div className="hidden items-center gap-2 rounded-xl border border-violet-200 bg-violet-50 px-3 py-2 text-violet-900 md:flex">
                    <Clock3 size={17} className="shrink-0 text-violet-700" />
                    <div className="leading-tight">
                      <p className="text-sm font-semibold tabular-nums" aria-label="Philippine time">
                        {serverClockTime?.toLocaleTimeString("en-PH", { timeZone: "Asia/Manila", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: true }) ?? "Syncing server time..."}
                      </p>
                      <p className="mt-0.5 text-[10px] font-medium text-violet-700">
                        {serverClockTime?.toLocaleDateString("en-PH", { timeZone: "Asia/Manila", weekday: "short", month: "short", day: "numeric", year: "numeric" }) ?? (clockError ? "Server time unavailable" : "Philippine time")}
                      </p>
                      {clockError ? <button type="button" onClick={() => void syncServerClock()} title={clockError} className="mt-0.5 text-[10px] font-semibold text-red-600 hover:underline">{serverClockTime ? "Sync issue · retry" : "Retry server sync"}</button> : null}
                    </div>
                  </div>

                  <div className="relative" ref={notificationsRef}>
                    <button
                      type="button"
                      onClick={() => {
                        const opening = !isNotificationsOpen;
                        setIsNotificationsOpen(opening);
                        if (opening && (!adminNotifications || totalNotifications > 0)) {
                          void handleMarkAllNotificationsRead();
                        }
                      }}
                      className={`relative inline-flex h-11 w-11 items-center justify-center rounded-xl border transition ${totalNotifications ? "border-red-200 bg-red-50 text-red-700 hover:bg-red-100" : "border-violet-200 bg-violet-50 text-violet-700 hover:bg-violet-100"}`}
                      aria-label={totalNotifications ? `Notifications, ${totalNotifications} items need attention` : "Notifications"}
                      aria-expanded={isNotificationsOpen}
                      aria-controls="admin-notifications-panel"
                      title="Notifications"
                    >
                      <Bell size={19} className={totalNotifications ? "animate-pulse" : ""} />
                      {totalNotifications ? (
                        <span className="absolute -right-1 -top-1 inline-flex min-h-5 min-w-5 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold leading-none text-white ring-2 ring-white">
                          {totalNotifications > 99 ? "99+" : totalNotifications}
                        </span>
                      ) : null}
                    </button>
                    {isNotificationsOpen ? (
                      <section id="admin-notifications-panel" aria-label="Notifications" className="absolute right-0 z-50 mt-3 w-[min(22rem,calc(100vw-2rem))] overflow-hidden rounded-2xl border border-violet-200 bg-white shadow-[0_20px_55px_rgba(46,16,101,0.2)]">
                        <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-4 py-4">
                          <div>
                            <h2 className="text-sm font-semibold text-slate-900">Notifications</h2>
                            <p className="mt-1 text-xs text-slate-500">
                              {totalNotifications
                                ? [
                                  adminNotifications?.unreadPendingRequestCount ? `${adminNotifications.unreadPendingRequestCount} change request${adminNotifications.unreadPendingRequestCount === 1 ? "" : "s"}` : "",
                                  adminNotifications?.unreadSecurityAlertCount ? `${adminNotifications.unreadSecurityAlertCount} security alert${adminNotifications.unreadSecurityAlertCount === 1 ? "" : "s"}` : "",
                                  adminNotifications?.rejectedChangeRequestUnreadCount ? `${adminNotifications.rejectedChangeRequestUnreadCount} rejected request${adminNotifications.rejectedChangeRequestUnreadCount === 1 ? "" : "s"}` : "",
                                ].filter(Boolean).join(" · ")
                                : "You’re all caught up"}
                            </p>
                          </div>
                          <Link href="/admin/notifications" onClick={() => setIsNotificationsOpen(false)} className="shrink-0 text-xs font-semibold text-violet-700 hover:text-violet-900">
                            View all
                          </Link>
                        </div>
                        {notificationError ? (
                          <div role="alert" className="m-3 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">
                            <p>{notificationError}</p>
                            <button type="button" onClick={() => void refreshAdminNotifications()} className="mt-2 font-semibold underline">Try again</button>
                          </div>
                        ) : adminNotifications === null ? (
                          <p role="status" className="px-4 py-5 text-sm text-slate-500">Loading notifications...</p>
                        ) : (
                          <div className="max-h-[min(70vh,36rem)] overflow-y-auto">
                          {currentRole === "admin" && (!adminNotifications.auditArchiveEnabled || adminNotifications.pendingArchiveCount > 0 || !adminNotifications.securityAlertEmailEnabled || adminNotifications.pendingEmailCount > 0 || !adminNotifications.approvalEmailEnabled || adminNotifications.pendingApprovalEmailCount > 0) ? (
                            <div role="status" className="space-y-1 border-b border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
                              {!adminNotifications.auditArchiveEnabled ? <p>R2 audit archive is disabled. Configure the backend R2 settings to enable it.</p> : null}
                              {adminNotifications.pendingArchiveCount > 0 ? <p>{adminNotifications.pendingArchiveCount} audit event{adminNotifications.pendingArchiveCount === 1 ? "" : "s"} awaiting archive upload or retry.</p> : null}
                              {!adminNotifications.securityAlertEmailEnabled ? <p>Security alert email is not configured; alerts remain available in the Admin console.</p> : null}
                              {adminNotifications.pendingEmailCount > 0 ? <p>{adminNotifications.pendingEmailCount} security alert email{adminNotifications.pendingEmailCount === 1 ? "" : "s"} queued or retrying.</p> : null}
                              {!adminNotifications.approvalEmailEnabled ? <p>Editor approval email is not configured; change requests remain in the Admin console.</p> : null}
                              {adminNotifications.pendingApprovalEmailCount > 0 ? <p>{adminNotifications.pendingApprovalEmailCount} Editor approval email{adminNotifications.pendingApprovalEmailCount === 1 ? "" : "s"} queued or retrying.</p> : null}
                            </div>
                          ) : null}
                          {adminNotifications.securityAlerts.length ? (
                            <ul className="divide-y divide-red-100 border-b border-slate-100 bg-red-50/60">
                              {adminNotifications.securityAlerts.map((alert) => {
                                const unread = isAfterReadThrough(alert.createdAt, adminNotifications.notificationReadThrough);
                                return (
                                <li key={alert.id} className="px-4 py-3">
                                  <div className="flex items-start gap-3">
                                    <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${unread ? alert.severity === "high" ? "bg-red-600" : "bg-amber-500" : "bg-slate-300"}`} aria-hidden="true" />
                                    <div className="min-w-0 flex-1">
                                      <p className="text-sm font-semibold text-slate-900">{alert.title}</p>
                                      <p className="mt-1 text-xs leading-5 text-slate-700">{alert.summary}</p>
                                      <p className="mt-1 text-[11px] text-slate-500">{unread ? "Unread" : "Read"} · IP {alert.sourceIp} · {formatNotificationTime(alert.createdAt)}</p>
                                      <Link href="/admin/audit-logs" onClick={() => setIsNotificationsOpen(false)} className="mt-2 inline-block text-xs font-semibold text-violet-800 hover:underline">
                                        Review audit history
                                      </Link>
                                    </div>
                                  </div>
                                </li>
                                );
                              })}
                            </ul>
                          ) : null}
                          {currentRole === "editor" && adminNotifications.rejectedChangeRequests.length ? (
                            <ul className="divide-y divide-red-100 border-b border-slate-100 bg-red-50/50">
                              {adminNotifications.rejectedChangeRequests.map((item) => (
                                <li key={item.id} className="px-4 py-3">
                                  <div className="flex items-start gap-3">
                                    <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${item.requesterReadAt ? "bg-slate-300" : "bg-red-600"}`} aria-hidden="true" />
                                    <div className="min-w-0 flex-1">
                                      <p className="text-sm font-semibold text-slate-900">Request rejected · {item.resource}</p>
                                      <p className="mt-1 text-xs text-slate-600">{item.action} · {formatNotificationTime(item.decidedAt ?? item.createdAt)}</p>
                                      {item.rejectionReason ? <p className="mt-2 text-xs leading-5 text-slate-700">Reason: {item.rejectionReason}</p> : null}
                                      {!item.requesterReadAt ? (
                                        <button type="button" onClick={() => void handleMarkRejectedRequestRead(item.id)} className="mt-2 text-xs font-semibold text-violet-800 hover:underline">
                                          Mark as read
                                        </button>
                                      ) : <p className="mt-2 text-[11px] text-slate-500">Read</p>}
                                    </div>
                                  </div>
                                </li>
                              ))}
                            </ul>
                          ) : null}
                          {adminNotifications.changeRequests.length ? (
                            <ul className="divide-y divide-amber-100 border-b border-slate-100 bg-amber-50/50">
                              {adminNotifications.changeRequests.map((item) => {
                                const unread = isAfterReadThrough(item.createdAt, adminNotifications.notificationReadThrough);
                                return (
                                <li key={item.id} className="px-4 py-3">
                                  <div className="flex items-start gap-3">
                                    <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${unread ? "bg-amber-500" : "bg-slate-300"}`} aria-hidden="true" />
                                    <div className="min-w-0 flex-1">
                                      <p className="text-sm font-semibold text-slate-900">{item.resource} · {item.action}</p>
                                      <p className="mt-0.5 text-xs text-slate-600">{unread ? "Unread" : "Read"} · Requested by {item.requesterName} · {formatNotificationTime(item.createdAt)}</p>
                                      <details className="mt-2">
                                        <summary className="cursor-pointer text-xs font-semibold text-violet-800">Review proposed change</summary>
                                        <ChangeRequestSummary item={item} />
                                      </details>
                                      {item.applicationError ? <p role="alert" className="mt-2 text-xs text-red-700">{item.applicationError}</p> : null}
                                      <div className="mt-3 flex flex-wrap gap-2">
                                        <button type="button" disabled={approvalBusyId === item.id} onClick={() => void handleApproveChangeRequest(item.id)} className="rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-60">
                                          {approvalBusyId === item.id ? "Applying..." : item.status === "approved" ? "Retry apply" : "Approve & apply"}
                                        </button>
                                        {item.status === "pending" ? <button type="button" disabled={approvalBusyId === item.id} onClick={() => void handleRejectChangeRequest(item.id)} className="rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-60">Reject</button> : null}
                                      </div>
                                    </div>
                                  </div>
                                </li>
                                );
                              })}
                            </ul>
                          ) : null}
                          {!adminNotifications.securityAlerts.length && !adminNotifications.changeRequests.length && !adminNotifications.rejectedChangeRequests.length ? (
                          <p className="px-4 py-5 text-sm text-slate-500">No new notifications.</p>
                          ) : null}
                          </div>
                        )}
                        <div className="border-t border-slate-100 bg-slate-50 px-4 py-3 text-[11px] text-slate-500">Notifications are checked automatically every 30 seconds.</div>
                      </section>
                    ) : null}
                  </div>

                  <div className="hidden items-center gap-2 rounded-full border border-violet-200 bg-violet-50 px-2.5 py-1.5 text-sm text-violet-800 sm:flex">
                    <span className="flex h-7 w-7 items-center justify-center rounded-full bg-violet-700 text-xs font-semibold text-white">
                      {(user?.fullName ?? "A").charAt(0).toUpperCase()}
                    </span>
                    <span className="font-medium">{user?.fullName ?? "Admin"}</span>
                  </div>
                </div>
              </div>
            </header>

            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
