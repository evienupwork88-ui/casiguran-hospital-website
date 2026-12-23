"use client";

import { ImageAttributionFields } from "@/components/admin/image-attribution-fields";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { AdminShell } from "@/components/admin/admin-shell";
import { AdminBadge, AdminButton, AdminCard, AdminModal, AdminTable } from "@/components/admin/ui";
import {
  createAnnouncement,
  deleteAnnouncement,
  getAdminAnnouncements,
  updateAnnouncement,
  type AnnouncementItem,
} from "@/lib/api/announcements";
import {
  createNews,
  deleteNews,
  getAdminNews,
  updateNews,
  type NewsItem,
} from "@/lib/api/news";
import {
  createEvent,
  deleteEvent,
  getAdminEvents,
  updateEvent,
  type EventItem,
} from "@/lib/api/events";
import { useNotifications } from "@/components/providers/notification-provider";
import { toDateTimeLocalValue, toIsoDateTime } from "@/lib/date-time";
import { bulkDeleteCmsRecords } from "@/lib/api/cms-bulk";

const emptyNewsForm = {
  title: "",
  slug: "",
  displayDate: "",
  excerpt: "",
  body: "",
  coverImageUrl: "",
  externalUrl: "",
  status: "draft" as "draft" | "published",
};

const emptyAnnouncementForm = {
  title: "",
  displayDate: "",
  excerpt: "",
  body: "",
  coverImageUrl: "",
  externalUrl: "",
  priority: "normal" as "normal" | "urgent",
  status: "draft" as "draft" | "published",
  publishAt: "",
  expiresAt: "",
};

const emptyEventForm = {
  title: "",
  excerpt: "",
  body: "",
  location: "",
  startAt: "",
  endAt: "",
  coverImageUrl: "",
  externalUrl: "",
  status: "draft" as "draft" | "published",
};

type NewsForm = typeof emptyNewsForm;
type AnnouncementForm = typeof emptyAnnouncementForm;
type EventForm = typeof emptyEventForm;
type SharedContentForm = {
  title: string;
  displayDate?: string;
  excerpt: string;
  body: string;
  coverImageUrl: string;
  externalUrl: string;
  status: "draft" | "published";
};
type ContentType = "news" | "announcement" | "event";
type ManagedItem =
  | { type: "news"; item: NewsItem }
  | { type: "announcement"; item: AnnouncementItem }
  | { type: "event"; item: EventItem };

function itemDate(item: ManagedItem): string {
  if (item.type === "news") return item.item.displayDate || item.item.publishedAt || item.item.createdAt;
  if (item.type === "announcement") return item.item.displayDate || item.item.publishAt || item.item.createdAt;
  return item.item.startAt || item.item.createdAt;
}

function formatDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleDateString("en-PH", { year: "numeric", month: "short", day: "numeric" });
}

function SharedContentFields({
  form,
  onChange,
  bodyRequired,
  coverImageFile,
  setCoverImageFile,
}: {
  form: SharedContentForm;
  onChange: (updates: Partial<SharedContentForm>) => void;
  bodyRequired: boolean;
  coverImageFile: File | null;
  setCoverImageFile: (file: File | null) => void;
}) {
  const [selectedImagePreview, setSelectedImagePreview] = useState<string | null>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!coverImageFile) {
      setSelectedImagePreview(null);
      return;
    }

    const previewUrl = URL.createObjectURL(coverImageFile);
    setSelectedImagePreview(previewUrl);
    return () => URL.revokeObjectURL(previewUrl);
  }, [coverImageFile]);

  return (
    <div className="grid gap-5 md:grid-cols-2">
      <label className="block text-sm font-medium text-slate-700 md:col-span-2">
        Title
        <input
          maxLength={200}
          value={form.title}
          onChange={(event) => onChange({ title: event.target.value })}
          className="mt-2 w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2.5 text-slate-900 outline-none transition focus:border-violet-500 focus:bg-white"
          required
        />
      </label>
      <label className="block text-sm font-medium text-slate-700">
        Status
        <select
          value={form.status}
          onChange={(event) => onChange({ status: event.target.value as SharedContentForm["status"] })}
          className="mt-2 w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2.5 text-slate-900 outline-none transition focus:border-violet-500 focus:bg-white"
        >
          <option value="draft">Draft</option>
          <option value="published">Published</option>
        </select>
      </label>
      {form.displayDate !== undefined ? (
        <label className="block text-sm font-medium text-slate-700">
          Display date
          <input
            type="date"
            value={form.displayDate}
            onChange={(event) => onChange({ displayDate: event.target.value })}
            className="mt-2 w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2.5 text-slate-900 outline-none transition focus:border-violet-500 focus:bg-white"
          />
          <span className="mt-1 block text-xs font-normal text-slate-500">
            Date shown publicly; separate from when the post is published.
          </span>
        </label>
      ) : null}
      <label className="block text-sm font-medium text-slate-700 md:col-span-2">
        External post link
        <input
          type="url"
          maxLength={2048}
          value={form.externalUrl}
          onChange={(event) => onChange({ externalUrl: event.target.value })}
          className="mt-2 w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2.5 text-slate-900 outline-none transition focus:border-violet-500 focus:bg-white"
          placeholder="https://example.com/post"
        />
        <span className="mt-1 block text-xs font-normal text-slate-500">
          When published, clicking the post or thumbnail opens this link.
        </span>
      </label>
      <label className="block text-sm font-medium text-slate-700 md:col-span-2">
        Preview caption
        <textarea
          maxLength={300}
          value={form.excerpt}
          onChange={(event) => onChange({ excerpt: event.target.value })}
          className="mt-2 min-h-24 w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2.5 text-slate-900 outline-none transition focus:border-violet-500 focus:bg-white"
        />
      </label>
      <label className="block text-sm font-medium text-slate-700 md:col-span-2">
        Content
        <textarea
          maxLength={20000}
          value={form.body}
          onChange={(event) => onChange({ body: event.target.value })}
          className="mt-2 min-h-36 w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2.5 text-slate-900 outline-none transition focus:border-violet-500 focus:bg-white"
          required={bodyRequired && !form.externalUrl.trim()}
        />
        <span className="mt-1 block text-xs font-normal text-slate-500">
          {bodyRequired ? "Optional when an external link is set." : "Optional."}
        </span>
      </label>
      <label className="block text-sm font-medium text-slate-700 md:col-span-2">
        Cover image upload
        <input
          ref={imageInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) setCoverImageFile(file);
          }}
          className="mt-2 block w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2.5 text-sm text-slate-900 file:mr-3 file:rounded-lg file:border-0 file:bg-violet-100 file:px-3 file:py-2 file:font-semibold file:text-violet-800"
        />
        <span className="mt-1 block text-xs font-normal text-slate-500">JPG, PNG, or WebP up to 5 MB. Images keep their original proportions and fit the card width.</span>
      </label>
            <ImageAttributionFields files={coverImageFile ? [coverImageFile] : []} />
      {(selectedImagePreview || form.coverImageUrl) ? (
        <div className="md:col-span-2">
          <div className="flex items-start justify-between gap-3">
            <p className="text-sm font-medium text-slate-700">{coverImageFile ? "Selected cover preview" : "Current cover image"}</p>
            <button
              type="button"
              onClick={() => {
                setCoverImageFile(null);
                if (imageInputRef.current) imageInputRef.current.value = "";
                onChange({ coverImageUrl: "" });
              }}
              className="text-sm font-medium text-red-700 hover:text-red-800"
            >
              Remove image
            </button>
          </div>
          <div className="mt-2 overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={selectedImagePreview || form.coverImageUrl}
              key={selectedImagePreview || form.coverImageUrl}
              alt="Cover image preview"
              className="block h-auto max-h-72 w-full object-contain"
              onError={(event) => { event.currentTarget.hidden = true; }}
            />
          </div>
        </div>
      ) : null}
    </div>
  );
}

function NewsSpecificFields({
  form,
  setForm,
}: {
  form: NewsForm;
  setForm: React.Dispatch<React.SetStateAction<NewsForm>>;
}) {
  return (
    <label className="mt-5 block text-sm font-medium text-slate-700">
      Slug
      <input
        maxLength={200}
        value={form.slug}
        onChange={(event) => setForm((current) => ({ ...current, slug: event.target.value }))}
        className="mt-2 w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2.5 text-slate-900 outline-none transition focus:border-violet-500 focus:bg-white"
        placeholder="health-update"
        required
      />
    </label>
  );
}

function AnnouncementSpecificFields({
  form,
  setForm,
}: {
  form: AnnouncementForm;
  setForm: React.Dispatch<React.SetStateAction<AnnouncementForm>>;
}) {
  return (
    <div className="grid gap-5 md:grid-cols-2">
      <label className="block text-sm font-medium text-slate-700">
        Priority
        <select
          value={form.priority}
          onChange={(event) => setForm((current) => ({ ...current, priority: event.target.value as AnnouncementForm["priority"] }))}
          className="mt-2 w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2.5 text-slate-900 outline-none transition focus:border-violet-500 focus:bg-white"
        >
          <option value="normal">Normal</option>
          <option value="urgent">Urgent</option>
        </select>
      </label>
      <label className="block text-sm font-medium text-slate-700">
        Publish date
        <input
          type="datetime-local"
          value={form.publishAt}
          onChange={(event) => setForm((current) => ({ ...current, publishAt: event.target.value }))}
          className="mt-2 w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2.5 text-slate-900 outline-none transition focus:border-violet-500 focus:bg-white"
        />
      </label>
      <label className="block text-sm font-medium text-slate-700">
        Expiration date
        <input
          type="datetime-local"
          value={form.expiresAt}
          onChange={(event) => setForm((current) => ({ ...current, expiresAt: event.target.value }))}
          className="mt-2 w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2.5 text-slate-900 outline-none transition focus:border-violet-500 focus:bg-white"
        />
      </label>
    </div>
  );
}

function EventSpecificFields({
  form,
  setForm,
}: {
  form: EventForm;
  setForm: React.Dispatch<React.SetStateAction<EventForm>>;
}) {
  return (
    <div className="grid gap-5 md:grid-cols-2">
      <label className="block text-sm font-medium text-slate-700">
        Start date & time
        <input type="datetime-local" required value={form.startAt} onChange={(event) => setForm((current) => ({ ...current, startAt: event.target.value }))} className="mt-2 w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2.5 text-slate-900" />
      </label>
      <label className="block text-sm font-medium text-slate-700">
        End date & time
        <input type="datetime-local" value={form.endAt} onChange={(event) => setForm((current) => ({ ...current, endAt: event.target.value }))} className="mt-2 w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2.5 text-slate-900" />
      </label>
      <label className="block text-sm font-medium text-slate-700">
        Location
        <input maxLength={200} value={form.location} onChange={(event) => setForm((current) => ({ ...current, location: event.target.value }))} className="mt-2 w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2.5 text-slate-900" />
      </label>
    </div>
  );
}

export function NewsUpdatesManager() {
  const [news, setNews] = useState<NewsItem[]>([]);
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);
  const [events, setEvents] = useState<EventItem[]>([]);
  const [contentType, setContentType] = useState<ContentType>("news");
  const [newsForm, setNewsForm] = useState(emptyNewsForm);
  const [announcementForm, setAnnouncementForm] = useState(emptyAnnouncementForm);
  const [eventForm, setEventForm] = useState(emptyEventForm);
  const [createCoverImageFile, setCreateCoverImageFile] = useState<File | null>(null);
  const [editCoverImageFile, setEditCoverImageFile] = useState<File | null>(null);
  const [editing, setEditing] = useState<ManagedItem | null>(null);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [selectedItems, setSelectedItems] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [error, setError] = useState("");
  const { showSuccess, showError } = useNotifications();

  const loadItems = useCallback(async () => {
    try {
      const [newsItems, announcementItems, eventItems] = await Promise.all([getAdminNews(), getAdminAnnouncements(), getAdminEvents()]);
      setNews(newsItems);
      setAnnouncements(announcementItems);
      setEvents(eventItems);
      setSelectedItems([]);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Unable to load news and updates.");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadItems();
  }, [loadItems]);

  const items: ManagedItem[] = [
    ...news.map((item) => ({ type: "news" as const, item })),
    ...announcements.map((item) => ({ type: "announcement" as const, item })),
    ...events.map((item) => ({ type: "event" as const, item })),
  ].sort((left, right) => new Date(itemDate(right)).getTime() - new Date(itemDate(left)).getTime());

  function resetEditor() {
    setEditing(null);
    setIsFormOpen(false);
    setNewsForm(emptyNewsForm);
    setAnnouncementForm(emptyAnnouncementForm);
    setEventForm(emptyEventForm);
    setCreateCoverImageFile(null);
    setEditCoverImageFile(null);
    setError("");
  }

  function beginEdit(item: ManagedItem) {
    setEditing(item);
    setIsFormOpen(true);
    setEditCoverImageFile(null);
    setContentType(item.type);
    if (item.type === "news") {
      setNewsForm({
        title: item.item.title,
        slug: item.item.slug,
        displayDate: item.item.displayDate ?? "",
        excerpt: item.item.excerpt ?? "",
        body: item.item.body,
        coverImageUrl: item.item.coverImageUrl ?? "",
        externalUrl: item.item.externalUrl ?? "",
        status: item.item.status,
      });
    } else if (item.type === "announcement") {
      setAnnouncementForm({
        title: item.item.title,
        displayDate: item.item.displayDate ?? "",
        excerpt: item.item.excerpt ?? "",
        body: item.item.body,
        coverImageUrl: item.item.coverImageUrl ?? "",
        externalUrl: item.item.externalUrl ?? "",
        priority: item.item.priority,
        status: item.item.status,
        publishAt: toDateTimeLocalValue(item.item.publishAt),
        expiresAt: toDateTimeLocalValue(item.item.expiresAt),
      });
    } else {
      setEventForm({
        title: item.item.title,
        excerpt: item.item.excerpt ?? "",
        body: item.item.description ?? "",
        location: item.item.location ?? "",
        startAt: toDateTimeLocalValue(item.item.startAt),
        endAt: toDateTimeLocalValue(item.item.endAt),
        coverImageUrl: item.item.coverImageUrl ?? "",
        externalUrl: item.item.externalUrl ?? "",
        status: item.item.status,
      });
    }
    setError("");
  }

  function beginCreate() {
    resetEditor();
    setContentType("news");
    setIsFormOpen(true);
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setIsSubmitting(true);

    try {
      if (contentType === "news") {
        if (editing?.type === "news") {
          await updateNews(editing.item.id, { ...newsForm, coverImage: editCoverImageFile });
          showSuccess("News post updated.", "Saved");
        } else if (editing) {
          throw new Error("The selected content type does not match the item being edited.");
        } else {
          await createNews({ ...newsForm, coverImage: createCoverImageFile });
          showSuccess("News post created.", "Saved");
        }
      } else if (contentType === "announcement") {
        const payload = {
          ...announcementForm,
          coverImage: editing ? editCoverImageFile : createCoverImageFile,
          publishAt: announcementForm.publishAt ? toIsoDateTime(announcementForm.publishAt) : "",
          expiresAt: announcementForm.expiresAt ? toIsoDateTime(announcementForm.expiresAt) : "",
        };
        if (editing?.type === "announcement") {
          await updateAnnouncement(editing.item.id, payload);
          showSuccess("Update saved.", "Saved");
        } else if (editing) {
          throw new Error("The selected content type does not match the item being edited.");
        } else {
          await createAnnouncement(payload);
          showSuccess("Update created.", "Saved");
        }
      } else {
        const { body, ...eventFields } = eventForm;
        const payload = {
          ...eventFields,
          description: body,
          coverImage: editing ? editCoverImageFile : createCoverImageFile,
          startAt: toIsoDateTime(eventForm.startAt),
          endAt: eventForm.endAt ? toIsoDateTime(eventForm.endAt) : "",
        };
        if (editing?.type === "event") {
          await updateEvent(editing.item.id, payload);
          showSuccess("Event updated.", "Saved");
        } else if (editing) {
          throw new Error("The selected content type does not match the item being edited.");
        } else {
          await createEvent(payload);
          showSuccess("Event created.", "Saved");
        }
      }

      resetEditor();
      await loadItems();
    } catch (submitError) {
      const message = submitError instanceof Error ? submitError.message : "Unable to save news and updates.";
      setError(message);
      showError(message, "Unable to save");
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleDelete(item: ManagedItem) {
    if (!window.confirm(`Delete "${item.item.title}"?`)) return;
    try {
      if (item.type === "news") await deleteNews(item.item.id);
      else if (item.type === "announcement") await deleteAnnouncement(item.item.id);
      else await deleteEvent(item.item.id);
      showSuccess("Item deleted.", "Deleted");
      await loadItems();
    } catch (deleteError) {
      showError(deleteError instanceof Error ? deleteError.message : "Unable to delete item.", "Delete failed");
    }
  }

  async function handleBulkDelete() {
    const selected = items.filter((item) => selectedItems.includes(`${item.type}:${item.item.id}`));
    if (!selected.length || !window.confirm(`Delete ${selected.length} selected item${selected.length === 1 ? "" : "s"}?`)) return;
    const groups = [
      { resource: "news" as const, ids: selected.filter((item) => item.type === "news").map((item) => item.item.id) },
      { resource: "announcements" as const, ids: selected.filter((item) => item.type === "announcement").map((item) => item.item.id) },
      { resource: "events" as const, ids: selected.filter((item) => item.type === "event").map((item) => item.item.id) },
    ].filter((group) => group.ids.length > 0);
    if (groups.some((group) => group.ids.length > 100)) {
      showError("Select no more than 100 items of each type per bulk action.", "Too many items selected");
      return;
    }
    setIsDeleting(true);
    try {
      const results = await Promise.allSettled(groups.map((group) => bulkDeleteCmsRecords(group.resource, group.ids)));
      const succeeded = results.reduce((sum, result) => sum + (result.status === "fulfilled" ? result.value.succeeded : 0), 0);
      const failed = selected.length - succeeded;
      const failures = results.flatMap((result, index) => {
        const resource = groups[index].resource;
        if (result.status === "rejected") {
          return [`${resource}: ${result.reason instanceof Error ? result.reason.message : "Request failed"}`];
        }
        return result.value.failures.map((failure) => `${resource} item ${failure.row - 1}: ${failure.message}`);
      });
      if (editing && selected.some((item) => item.type === editing.type && item.item.id === editing.item.id)) resetEditor();
      setSelectedItems([]);
      if (failed) {
        showError(`${succeeded} deleted; ${failed} failed.\n${failures.join("\n")}`, "Some items were not deleted");
      } else {
        showSuccess(`${succeeded} item${succeeded === 1 ? "" : "s"} deleted.`, "Deleted");
      }
      await loadItems();
    } finally {
      setIsDeleting(false);
    }
  }

  function renderForm(mode: "create" | "edit") {
    return (
      <form onSubmit={handleSubmit} className="space-y-5">
        {mode === "create" ? (
          <label className="mb-5 block max-w-sm text-sm font-medium text-slate-700">
            Type
            <select
              value={contentType}
              onChange={(event) => setContentType(event.target.value as ContentType)}
              className="mt-2 w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2.5 text-slate-900 outline-none transition focus:border-violet-500 focus:bg-white"
            >
              <option value="news">News post</option>
              <option value="announcement">Update / announcement</option>
              <option value="event">Event</option>
            </select>
          </label>
        ) : null}
        {contentType === "news" ? (
          <>
            <SharedContentFields
              form={newsForm}
              onChange={(updates) => setNewsForm((current) => ({ ...current, ...updates }))}
              bodyRequired
              coverImageFile={mode === "edit" ? editCoverImageFile : createCoverImageFile}
              setCoverImageFile={mode === "edit" ? setEditCoverImageFile : setCreateCoverImageFile}
            />
            <NewsSpecificFields form={newsForm} setForm={setNewsForm} />
          </>
        ) : contentType === "announcement" ? (
          <>
            <SharedContentFields
              form={announcementForm}
              onChange={(updates) => setAnnouncementForm((current) => ({ ...current, ...updates }))}
              bodyRequired
              coverImageFile={mode === "edit" ? editCoverImageFile : createCoverImageFile}
              setCoverImageFile={mode === "edit" ? setEditCoverImageFile : setCreateCoverImageFile}
            />
            <AnnouncementSpecificFields form={announcementForm} setForm={setAnnouncementForm} />
          </>
        ) : (
          <>
            <SharedContentFields
              form={eventForm}
              onChange={(updates) => setEventForm((current) => ({ ...current, ...updates }))}
              bodyRequired={false}
              coverImageFile={mode === "edit" ? editCoverImageFile : createCoverImageFile}
              setCoverImageFile={mode === "edit" ? setEditCoverImageFile : setCreateCoverImageFile}
            />
            <EventSpecificFields form={eventForm} setForm={setEventForm} />
          </>
        )}
        {error ? (
          <div role="alert" className="mt-5 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>
        ) : null}
        <div className="mt-6 flex justify-end gap-3">
          <button type="button" onClick={resetEditor} disabled={isSubmitting} className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60">
            Cancel
          </button>
          <button type="submit" disabled={isSubmitting} className="rounded-xl bg-violet-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-violet-800 disabled:cursor-not-allowed disabled:bg-violet-400">
            {isSubmitting ? "Saving..." : mode === "edit" ? "Save changes" : "Publish / save"}
          </button>
        </div>
      </form>
    );
  }

  return (
    <AdminShell title="News and Updates">
      <div className="mb-5 flex items-center justify-between gap-4">
        <p className="max-w-3xl text-sm leading-6 text-slate-600">Manage news, announcements, and events from one place. Published events appear in the homepage calendar.</p>
        <AdminButton type="button" onClick={beginCreate} className="whitespace-nowrap">Add item</AdminButton>
      </div>

        {selectedItems.length > 0 ? (
        <div className="mb-3 flex items-center justify-between rounded-xl bg-violet-50 px-4 py-3">
          <span className="text-sm font-medium text-violet-900">{selectedItems.length} selected</span>
          <button type="button" onClick={() => void handleBulkDelete()} disabled={isDeleting} className="rounded-lg bg-red-700 px-3 py-2 text-sm font-semibold text-white hover:bg-red-800 disabled:opacity-50">{isDeleting ? "Deleting..." : "Delete selected"}</button>
        </div>
      ) : null}
      <div className="hidden xl:block">
        <AdminTable wrapperClassName="overflow-x-auto" className="table-fixed">
          <colgroup>
            <col style={{ width: "40px" }} />
            <col style={{ width: "80px" }} />
            <col style={{ width: "36%" }} />
            <col style={{ width: "12%" }} />
            <col style={{ width: "12%" }} />
            <col style={{ width: "12%" }} />
            <col />
          </colgroup>
          <thead className="bg-slate-50">
            <tr>
              <th className="w-10 px-4 py-3">
                <input
                  type="checkbox"
                  aria-label="Select all news, updates, and events"
                  checked={items.length > 0 && selectedItems.length === items.length}
                  onChange={(event) => setSelectedItems(event.target.checked ? items.map((item) => `${item.type}:${item.item.id}`) : [])}
                />
              </th>
              <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">Image</th>
              <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">Title</th>
              <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">Type</th>
              <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">Status</th>
              <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">Date</th>
              <th className="px-5 py-3 text-right text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {isLoading ? (
              <tr><td colSpan={7} className="px-5 py-8 text-center text-sm text-slate-500">Loading news and updates...</td></tr>
            ) : error && items.length === 0 ? (
              <tr><td colSpan={7} className="px-5 py-8 text-center text-sm text-red-700">{error}</td></tr>
            ) : items.length === 0 ? (
              <tr><td colSpan={7} className="px-5 py-8 text-center text-sm text-slate-500">No news, updates, or events yet.</td></tr>
            ) : items.map((item) => (
              <tr key={`${item.type}-${item.item.id}`} className="hover:bg-slate-50">
                <td className="px-4 py-4">
                  <input
                    type="checkbox"
                    aria-label={`Select ${item.item.title}`}
                    checked={selectedItems.includes(`${item.type}:${item.item.id}`)}
                    onChange={(event) => setSelectedItems((current) => event.target.checked ? [...current, `${item.type}:${item.item.id}`] : current.filter((id) => id !== `${item.type}:${item.item.id}`))}
                  />
                </td>
                <td className="px-4 py-3">
                  {item.item.coverImageUrl ? (
                    <>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={item.item.coverImageUrl}
                        alt={`${item.item.title} cover`}
                        className="block h-auto max-h-14 w-auto max-w-24 object-contain"
                        onError={(event) => { event.currentTarget.hidden = true; }}
                      />
                    </>
                  ) : <span className="text-xs text-slate-400">None</span>}
                </td>
                <td className="px-5 py-4 text-sm font-medium text-slate-900">
                  <p className="line-clamp-2 break-words">{item.item.title}</p>
                </td>
                <td className="px-5 py-4 text-sm text-slate-700">{item.type === "news" ? "News post" : item.type === "event" ? "Event" : item.item.priority === "urgent" ? "Urgent update" : "Update"}</td>
                <td className="px-5 py-4 text-sm text-slate-700">
                  <AdminBadge variant={item.item.status === "published" ? "success" : "neutral"}>{item.item.status}</AdminBadge>
                </td>
                <td className="px-5 py-4 text-sm text-slate-700">{formatDate(itemDate(item))}</td>
                <td className="px-5 py-4 text-right text-sm">
                  <button type="button" onClick={() => beginEdit(item)} className="font-semibold text-violet-700 hover:text-violet-900">Edit</button>
                  <button type="button" onClick={() => void handleDelete(item)} className="ml-4 font-semibold text-red-700 hover:text-red-900">Delete</button>
                </td>
              </tr>
            ))}
          </tbody>
        </AdminTable>
      </div>

      <div className="mt-4 space-y-3 xl:hidden">
        {isLoading ? <p className="text-sm text-slate-500">Loading news and updates...</p>
          : items.length === 0 ? <AdminCard className="text-center">No news, updates, or events yet.</AdminCard>
          : items.map((item) => (
            <AdminCard key={`${item.type}-${item.item.id}`} className="p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <input type="checkbox" aria-label={`Select ${item.item.title}`} checked={selectedItems.includes(`${item.type}:${item.item.id}`)} onChange={(event) => setSelectedItems((current) => event.target.checked ? [...current, `${item.type}:${item.item.id}`] : current.filter((id) => id !== `${item.type}:${item.item.id}`))} />
                  <p className="mt-2 break-words font-semibold text-slate-900">{item.item.title}</p>
                </div>
                <AdminBadge variant={item.item.status === "published" ? "success" : "neutral"}>{item.item.status}</AdminBadge>
              </div>
            <div className="mt-3">
              {item.item.coverImageUrl ? (
                <>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={item.item.coverImageUrl} alt={`${item.item.title} cover`} className="block h-20 w-28 rounded-lg object-cover" onError={(event) => { event.currentTarget.hidden = true; }} />
                </>
              ) : <p className="text-xs text-slate-400">No image</p>}
            </div>
              <p className="mt-2 text-xs text-slate-600">{item.type === "news" ? "News post" : item.type === "event" ? "Event" : item.item.priority === "urgent" ? "Urgent update" : "Update"} · {formatDate(itemDate(item))}</p>
            <div className="mt-3 flex gap-2"><AdminButton type="button" variant="secondary" onClick={() => beginEdit(item)} className="text-xs">Edit</AdminButton><button type="button" onClick={() => void handleDelete(item)} className="rounded-lg border border-red-300 px-3 py-2 text-xs font-semibold text-red-800">Delete</button></div>
            </AdminCard>
          ))}
      </div>

      <AdminModal open={isFormOpen} size="lg" closeOnOutsideClick={false} title={editing ? `Edit ${editing.type === "news" ? "news post" : editing.type === "event" ? "event" : "update"}` : "Add item"} onClose={() => { if (!isSubmitting) resetEditor(); }}>
        {renderForm(editing ? "edit" : "create")}
      </AdminModal>

      <div className="mt-6">
        <Link href="/admin/content" className="text-sm font-medium text-violet-700 hover:text-violet-800">← Back to content overview</Link>
      </div>
    </AdminShell>
  );
}
