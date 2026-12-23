"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AdminShell } from "@/components/admin/admin-shell";
import { AdminBadge, AdminButton, AdminCard, AdminEmptyState } from "@/components/admin/ui";
import { useNotifications } from "@/components/providers/notification-provider";
import { ApiRequestError, getMe, logout, type AuthUser } from "@/lib/api/auth";
import { getAdminAnnouncements, type AnnouncementItem } from "@/lib/api/announcements";
import { getAdminDocuments, type DocumentItem } from "@/lib/api/documents";
import { getAdminEvents, type EventItem } from "@/lib/api/events";
import { getAdminMedicalSummary } from "@/lib/api/medical-activities";
import { getAdminNews, type NewsItem } from "@/lib/api/news";
import { getAdminPages, type PageItem } from "@/lib/api/pages";

type DashboardStat = {
  label: string;
  count: number;
  href: string;
  meta: string;
};

type RecentItem = {
  id: string;
  title: string;
  section: string;
  href: string;
  updatedAt: string | null;
};

type MedicalSummary = Awaited<ReturnType<typeof getAdminMedicalSummary>>;

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

export default function AdminDashboardPage() {
  const router = useRouter();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [stats, setStats] = useState<DashboardStat[]>([]);
  const [recentItems, setRecentItems] = useState<RecentItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [contentError, setContentError] = useState("");
  const [contentRetry, setContentRetry] = useState(0);
  const [medicalSummary, setMedicalSummary] = useState<MedicalSummary | null>(null);
  const [isSummaryLoading, setIsSummaryLoading] = useState(true);
  const [summaryError, setSummaryError] = useState("");
  const [summaryRetry, setSummaryRetry] = useState(0);
  const [userError, setUserError] = useState("");
  const { showSuccess, showError } = useNotifications();

  useEffect(() => {
    async function loadUser() {
      try {
        const currentUser = await getMe();
        setUser(currentUser);
      } catch (error) {
        if (error instanceof ApiRequestError && error.status === 401) {
          router.replace("/admin/login");
          return;
        }

        setUserError("Unable to verify the admin session. Please check the backend connection and try again.");
      }
    }

    void loadUser();
  }, [router]);

  useEffect(() => {
    if (!user) return;
    let isCurrent = true;

    async function loadDashboardContent() {
      setIsLoading(true);
      setContentError("");

      try {
        const [news, announcements, events, documents, pages] = await Promise.all([
          getAdminNews(),
          getAdminAnnouncements(),
          getAdminEvents(),
          getAdminDocuments(),
          getAdminPages(),
        ]);

        const nextStats: DashboardStat[] = [
          { label: "News and updates", count: news.length + announcements.length, href: "/admin/news", meta: "Public posts and notices" },
          { label: "Events", count: events.length, href: "/admin/events", meta: "Upcoming activities" },
          { label: "Documents", count: documents.length, href: "/admin/documents", meta: "Reports and files" },
          { label: "Pages", count: pages.length, href: "/admin/pages", meta: "Institutional pages" },
        ];

        const combined: RecentItem[] = [
          ...news.map((item: NewsItem) => ({
            id: `news-${item.id}`,
            title: item.title,
            section: "News and updates",
            href: "/admin/news",
            updatedAt: item.updatedAt ?? item.publishedAt ?? null,
          })),
          ...announcements.map((item: AnnouncementItem) => ({
            id: `announcement-${item.id}`,
            title: item.title,
            section: "News and updates",
            href: "/admin/news",
            updatedAt: item.updatedAt ?? item.publishAt ?? null,
          })),
          ...events.map((item: EventItem) => ({
            id: item.id,
            title: item.title,
            section: "Events",
            href: "/admin/events",
            updatedAt: item.updatedAt ?? item.startAt ?? null,
          })),
          ...documents.map((item: DocumentItem) => ({
            id: item.id,
            title: item.title,
            section: "Documents",
            href: "/admin/documents",
            updatedAt: item.publishedAt ?? item.createdAt ?? null,
          })),
          ...pages.map((item: PageItem) => ({
            id: item.slug,
            title: item.title,
            section: "Pages",
            href: "/admin/pages",
            updatedAt: item.updatedAt ?? null,
          })),
        ].sort((a, b) => {
          const first = a.updatedAt ? new Date(a.updatedAt).getTime() : 0;
          const second = b.updatedAt ? new Date(b.updatedAt).getTime() : 0;
          return second - first;
        }).slice(0, 5);

        if (!isCurrent) return;
        setStats(nextStats);
        setRecentItems(combined);
      } catch (error) {
        if (!isCurrent) return;
        if (error instanceof ApiRequestError && error.status === 401) {
          router.replace("/admin/login");
          return;
        }

        setStats([]);
        setRecentItems([]);
        setContentError(errorMessage(error, "Unable to load dashboard content. Please try again."));
      } finally {
        if (isCurrent) setIsLoading(false);
      }
    }

    void loadDashboardContent();
    return () => {
      isCurrent = false;
    };
  }, [router, user, contentRetry]);

  useEffect(() => {
    if (!user) return;
    let isCurrent = true;

    async function loadMedicalSummary() {
      setIsSummaryLoading(true);
      setSummaryError("");
      setMedicalSummary(null);

      try {
        const summary = await getAdminMedicalSummary();
        if (isCurrent) setMedicalSummary(summary);
      } catch (error) {
        if (!isCurrent) return;
        if (error instanceof ApiRequestError && error.status === 401) {
          router.replace("/admin/login");
          return;
        }

        setSummaryError(errorMessage(error, "Unable to load pending registrations."));
      } finally {
        if (isCurrent) setIsSummaryLoading(false);
      }
    }

    void loadMedicalSummary();
    return () => {
      isCurrent = false;
    };
  }, [router, user, summaryRetry]);

  async function handleLogout() {
    setIsLoggingOut(true);

    try {
      await logout();
      showSuccess("You have been logged out.", "Logged out");
      router.push("/admin/login");
      router.refresh();
    } catch {
      showError("Unable to log out cleanly. Please try again.", "Logout failed");
    } finally {
      setIsLoggingOut(false);
    }
  }

  if (!user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-100 text-slate-700">
        {userError || "Loading dashboard..."}
      </div>
    );
  }

  return (
    <AdminShell title="Dashboard" user={user} onLogout={handleLogout} isLoggingOut={isLoggingOut}>
      <div className="space-y-5">
        <AdminCard className="overflow-hidden !p-0">
          <div className="relative min-h-[110px] overflow-hidden bg-slate-200 md:min-h-[140px]">
            <div
              className="absolute inset-0 bg-cover bg-center"
              style={{ backgroundImage: "url('/cdh-hero.jpg')" }}
            />
            <div className="absolute inset-0 bg-[linear-gradient(90deg,rgba(24,15,55,0.95)_0%,rgba(46,16,101,0.78)_48%,rgba(46,16,101,0.28)_100%)]" />

            <div className="relative flex min-h-[110px] items-center p-4 md:min-h-[140px] md:px-8">
              <div className="max-w-full">
                <p className="text-xs font-semibold text-white">Casiguran District Hospital</p>
                <h2 className="image-overlay-heading mt-1 text-2xl font-semibold tracking-[-0.03em] md:text-4xl">Hospital administration dashboard</h2>
                <p className="mt-2 hidden text-sm text-white md:block md:whitespace-nowrap">
                  Manage hospital updates, services, documents, and website pages.
                </p>
              </div>
            </div>
          </div>
        </AdminCard>

        <section className="grid gap-4 lg:grid-cols-2">
          <AdminCard className="flex flex-col justify-between gap-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-slate-900">Pending registrations</h2>
                {isSummaryLoading ? (
                  <p role="status" className="mt-3 text-sm text-slate-600">Loading summary...</p>
                ) : summaryError ? (
                  <p role="alert" className="mt-3 text-sm text-red-700">{summaryError}</p>
                ) : medicalSummary ? (
                  <>
                    <p className="mt-2 text-3xl font-semibold tabular-nums text-slate-900">{medicalSummary.pendingRegistrations}</p>
                    <p className="mt-1 text-sm text-slate-600">
                      {medicalSummary.pendingRegistrations === 0
                        ? "No registrations are waiting for review."
                        : "Registrations are waiting for review."}
                    </p>
                  </>
                ) : null}
              </div>
              {!isSummaryLoading && !summaryError && medicalSummary ? (
                <AdminBadge variant={medicalSummary.pendingRegistrations > 0 ? "warning" : "success"}>
                  {medicalSummary.pendingRegistrations > 0 ? "Review needed" : "Up to date"}
                </AdminBadge>
              ) : null}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {summaryError ? (
                <AdminButton type="button" variant="secondary" onClick={() => setSummaryRetry((value) => value + 1)}>
                  Try again
                </AdminButton>
              ) : null}
              <Link href="/admin/medical-activities" className="text-sm font-semibold text-violet-700 hover:text-violet-900">
                Review registrations
              </Link>
            </div>
          </AdminCard>

          <AdminCard>
            <h2 className="text-base font-semibold text-slate-900">Quick actions</h2>
            <div className="mt-4 flex flex-wrap gap-2">
              <Link href="/admin/news" className="inline-flex min-h-9 items-center rounded-lg border border-violet-200 px-3.5 py-2 text-sm font-semibold text-violet-800 hover:bg-violet-50">
                Create news or update
              </Link>
              <Link href="/admin/events" className="inline-flex min-h-9 items-center rounded-lg border border-violet-200 px-3.5 py-2 text-sm font-semibold text-violet-800 hover:bg-violet-50">
                Create event
              </Link>
              <Link href="/admin/documents" className="inline-flex min-h-9 items-center rounded-lg border border-violet-200 px-3.5 py-2 text-sm font-semibold text-violet-800 hover:bg-violet-50">
                Upload document
              </Link>
            </div>
          </AdminCard>
        </section>

        <section aria-labelledby="dashboard-content-title">
          <div className="mb-3 flex items-center justify-between gap-3">
            <h2 id="dashboard-content-title" className="text-lg font-semibold text-slate-900">Content summary</h2>
            <span className="text-sm text-slate-500">{isLoading ? "Loading..." : contentError ? "" : "Updated"}</span>
          </div>

          {contentError ? (
            <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
              <p>{contentError}</p>
              <AdminButton type="button" variant="secondary" onClick={() => setContentRetry((value) => value + 1)}>
                Try again
              </AdminButton>
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {isLoading ? (
                Array.from({ length: 4 }).map((_, index) => (
                  <AdminCard key={index} role="status" className="animate-pulse">
                    <div className="h-3 w-24 rounded bg-slate-200" />
                    <div className="mt-4 h-8 w-14 rounded bg-slate-200" />
                    <div className="mt-4 h-3 w-32 rounded bg-slate-200" />
                  </AdminCard>
                ))
              ) : stats.length === 0 ? (
                <div className="sm:col-span-2 xl:col-span-4">
                  <AdminEmptyState title="No content data is available yet" description="Use the admin sections to add content." />
                </div>
              ) : (
                stats.map((stat) => (
                  <AdminCard key={stat.label} className="flex min-h-40 flex-col justify-between">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-sm font-medium text-slate-600">{stat.label}</p>
                        <p className="mt-3 text-3xl font-semibold tracking-[-0.04em] text-slate-900">{stat.count}</p>
                      </div>
                      <AdminBadge variant="brand">{stat.meta}</AdminBadge>
                    </div>
                    <div className="mt-4 flex items-center justify-between border-t border-slate-200 pt-3">
                      <span className="text-sm text-slate-600">{stat.count === 0 ? "No items yet" : "Content available"}</span>
                      <Link href={stat.href} className="text-sm font-semibold text-violet-700 hover:text-violet-900">
                        View all
                      </Link>
                    </div>
                  </AdminCard>
                ))
              )}
            </div>
          )}
        </section>

        <section aria-labelledby="dashboard-recent-title">
          <h2 id="dashboard-recent-title" className="mb-3 text-lg font-semibold text-slate-900">Recently updated</h2>
          {isLoading ? (
            <AdminCard role="status" className="text-sm text-slate-600">Loading recent updates...</AdminCard>
          ) : contentError ? null : recentItems.length === 0 ? (
            <AdminEmptyState title="No recent content updates yet." />
          ) : (
            <AdminCard className="divide-y divide-slate-100 !p-0">
              {recentItems.map((item) => (
                <div key={`${item.section}-${item.id}`} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-5">
                  <div className="min-w-0">
                    <AdminBadge variant="brand">{item.section}</AdminBadge>
                    <p className="mt-1 break-words text-sm font-medium text-slate-900">{item.title}</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-3">
                    <p className="text-xs text-slate-500">
                      {item.updatedAt ? new Date(item.updatedAt).toLocaleDateString() : "No date"}
                    </p>
                    <Link href={item.href} className="text-sm font-semibold text-violet-700 hover:text-violet-900">View</Link>
                  </div>
                </div>
              ))}
            </AdminCard>
          )}
        </section>
      </div>
    </AdminShell>
  );
}
