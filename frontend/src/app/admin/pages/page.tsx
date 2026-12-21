"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { AdminShell } from "@/components/admin/admin-shell";
import { AdminBadge, AdminButton, AdminCard, AdminEmptyState, AdminField } from "@/components/admin/ui";
import { getAdminPages, updatePage, type PageItem } from "@/lib/api/pages";
import { useNotifications } from "@/components/providers/notification-provider";

const pageConfig = [
  { slug: "mandate", label: "Mandate" },
  { slug: "about", label: "About the Hospital" },
  { slug: "vision", label: "Vision" },
  { slug: "mission", label: "Mission" },
  { slug: "service-pledge", label: "Service Pledge" },
];

export default function AdminPagesPage() {
  const [pages, setPages] = useState<PageItem[]>([]);
  const [selectedSlug, setSelectedSlug] = useState(pageConfig[0].slug);
  const [form, setForm] = useState({ title: "", body: "" });
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const { showSuccess, showError } = useNotifications();

  useEffect(() => {
    async function loadPages() {
      try {
        const data = await getAdminPages();
        setPages(data);

        const requestedSlug = new URLSearchParams(window.location.search).get("slug");
        const firstPage =
          data.find((page) => page.slug === requestedSlug) ??
          data.find((page) => page.slug === pageConfig[0].slug) ??
          data[0];
        if (firstPage) {
          setSelectedSlug(firstPage.slug);
          setForm({ title: firstPage.title, body: firstPage.body });
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : "Unable to load pages.");
      } finally {
        setIsLoading(false);
      }
    }

    loadPages();
  }, []);

  useEffect(() => {
    const selectedPage = pages.find((page) => page.slug === selectedSlug);
    if (selectedPage) {
      setForm({ title: selectedPage.title, body: selectedPage.body });
    }
  }, [selectedSlug, pages]);

  async function handleSave(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSuccess("");
    setIsSaving(true);

    try {
      const saved = await updatePage(selectedSlug, form);
      setPages((current) =>
        current.map((page) => (page.slug === saved.slug ? saved : page))
      );
      setForm({ title: saved.title, body: saved.body });
      setSuccess("Page content updated.");
      showSuccess("Page content updated.", "Saved");
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to save page.";
      setError(message);
      showError(message, "Unable to save page");
    } finally {
      setIsSaving(false);
    }
  }

  const selectedPage = pages.find((page) => page.slug === selectedSlug);

  return (
    <AdminShell title="Pages">
      <p className="mb-4 text-sm leading-6 text-slate-600">
        Edit the institutional pages displayed on the public website.
      </p>

      {error ? <div role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{error}</div> : null}
      {success ? <div role="status" className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{success}</div> : null}

      {isLoading ? (
        <AdminCard className="py-8 text-center text-slate-600">Loading page content...</AdminCard>
      ) : selectedPage ? (
        <>
          <div className="mb-4 xl:hidden">
            <AdminField label="Choose a page" htmlFor="mobile-page-select">
              <select
                id="mobile-page-select"
                value={selectedSlug}
                onChange={(event) => setSelectedSlug(event.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none transition focus:border-violet-500"
              >
                {pageConfig.map((item) => (
                  <option key={item.slug} value={item.slug}>{item.label}</option>
                ))}
              </select>
            </AdminField>
          </div>

          <div className="grid min-w-0 gap-4 xl:grid-cols-[220px_minmax(0,1fr)]">
            <aside className="hidden xl:block">
              <p className="mb-2 text-sm font-semibold text-slate-800">Choose a page</p>
              <nav aria-label="Public pages" className="space-y-1">
                {pageConfig.map((item) => (
                  <button
                    key={item.slug}
                    type="button"
                    aria-current={selectedSlug === item.slug ? "page" : undefined}
                    onClick={() => setSelectedSlug(item.slug)}
                    className={`w-full rounded-lg px-3 py-2.5 text-left text-sm font-medium transition-colors ${
                      selectedSlug === item.slug
                        ? "bg-violet-100 text-violet-900"
                        : "text-slate-700 hover:bg-violet-50"
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </nav>
            </aside>

            <AdminCard className="min-w-0">
              <div className="mb-4 flex min-w-0 flex-wrap items-center gap-2">
                <AdminBadge variant="brand">{selectedPage.slug}</AdminBadge>
                <h2 className="break-words text-lg font-semibold text-slate-900">{selectedPage.title}</h2>
              </div>
              <form onSubmit={handleSave} className="space-y-4">
                <AdminField label="Page title" htmlFor="page-title" required>
                  <input
                    id="page-title"
                    required
                    maxLength={200}
                    value={form.title}
                    onChange={(event) => setForm((current) => ({ ...current, title: event.target.value }))}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none transition focus:border-violet-500"
                  />
                </AdminField>
                <AdminField label="Page content" htmlFor="page-content" required>
                  <textarea
                    id="page-content"
                    required
                    maxLength={20000}
                    value={form.body}
                    onChange={(event) => setForm((current) => ({ ...current, body: event.target.value }))}
                    className="min-h-[220px] w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none transition focus:border-violet-500"
                  />
                </AdminField>
                <div className="flex justify-end border-t border-slate-100 pt-4">
                  <AdminButton type="submit" disabled={isSaving}>
                    {isSaving ? "Saving..." : "Save changes"}
                  </AdminButton>
                </div>
              </form>
            </AdminCard>
          </div>
        </>
      ) : (
        <AdminEmptyState title="No page content available" />
      )}

      <div className="mt-6">
        <Link href="/admin/content" className="text-sm font-medium text-violet-800 hover:text-violet-900">
          ← Back to content overview
        </Link>
      </div>
    </AdminShell>
  );
}
