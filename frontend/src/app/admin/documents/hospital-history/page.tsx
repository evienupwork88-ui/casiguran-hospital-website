"use client";

import { ImageAttributionFields } from "@/components/admin/image-attribution-fields";

import Link from "next/link";
import { useEffect, useState } from "react";
import { AdminShell } from "@/components/admin/admin-shell";
import { AdminButton, AdminCard, AdminEmptyState } from "@/components/admin/ui";
import { useNotifications } from "@/components/providers/notification-provider";
import {
  addHospitalHistoryCoverImages,
  getAdminPages,
  removeHospitalHistoryCoverImage,
  updatePage,
  type PageItem,
} from "@/lib/api/pages";

const inputClassName = "mt-2 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-violet-500";
const removeButtonClassName = "inline-flex min-h-9 items-center justify-center rounded-lg border border-red-300 bg-white px-3 py-2 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50";

export default function AdminHospitalHistoryPage() {
  const [page, setPage] = useState<PageItem | null>(null);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [coverImages, setCoverImages] = useState<File[]>([]);
  const [coverPreviews, setCoverPreviews] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [savingContent, setSavingContent] = useState(false);
  const [savingCover, setSavingCover] = useState(false);
  const [removingCoverIndex, setRemovingCoverIndex] = useState<number | null>(null);
  const [error, setError] = useState("");
  const { showSuccess, showError } = useNotifications();

  useEffect(() => {
    async function loadHistory() {
      try {
        const pages = await getAdminPages();
        const history = pages.find((item) => item.slug === "hospital-history");
        if (!history) throw new Error("Hospital History page is missing from the database.");
        setPage(history);
        setTitle(history.title);
        setBody(history.body);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Unable to load Hospital History.");
      } finally {
        setIsLoading(false);
      }
    }
    loadHistory();
  }, []);

  useEffect(() => {
    if (coverImages.length === 0) {
      setCoverPreviews([]);
      return;
    }
    const previewUrls = coverImages.map((file) => URL.createObjectURL(file));
    setCoverPreviews(previewUrls);
    return () => previewUrls.forEach((url) => URL.revokeObjectURL(url));
  }, [coverImages]);

  async function saveContent(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSavingContent(true);
    setError("");
    try {
      const saved = await updatePage("hospital-history", { title, body });
      setPage((current) => current ? { ...current, ...saved } : saved);
      setTitle(saved.title);
      setBody(saved.body);
      showSuccess("Hospital History content saved.", "Saved");
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unable to save Hospital History.";
      setError(message);
      showError(message, "Unable to save Hospital History");
    } finally {
      setSavingContent(false);
    }
  }

  async function saveCoverImages(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!coverImages.length) {
      setError("Choose at least one photo before uploading.");
      return;
    }
    setSavingCover(true);
    setError("");
    try {
      const saved = await addHospitalHistoryCoverImages(coverImages);
      setPage((current) => current ? { ...current, ...saved } : saved);
      setCoverImages([]);
      showSuccess("Hospital History slideshow photos uploaded.", "Saved");
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unable to upload the slideshow photos.";
      setError(message);
      showError(message, "Unable to upload photos");
    } finally {
      setSavingCover(false);
    }
  }

  async function removeCoverImage(index: number) {
    if (!window.confirm("Remove this photo from the Hospital History slideshow?")) return;
    setRemovingCoverIndex(index);
    setError("");
    try {
      const saved = await removeHospitalHistoryCoverImage(index);
      setPage((current) => current ? { ...current, ...saved } : saved);
      showSuccess("Slideshow photo removed.", "Removed");
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unable to remove the slideshow photo.";
      setError(message);
      showError(message, "Unable to remove photo");
    } finally {
      setRemovingCoverIndex(null);
    }
  }

  const existingCoverImages = page?.coverImages ?? (page?.coverImageUrl ? [{ url: page.coverImageUrl }] : []);
  const remainingSlots = Math.max(0, 10 - existingCoverImages.length);

  return (
    <AdminShell title="Hospital History">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm leading-6 text-slate-600">Edit the hospital history story and rotating header photos shown on the public page.</p>
        <Link href="/admin/documents" className="text-sm font-medium text-violet-700 hover:text-violet-800">Back to Documents</Link>
      </div>

      {error ? <div role="alert" className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div> : null}
      {isLoading ? (
        <AdminCard role="status" aria-busy="true" className="p-8 text-center text-slate-600">Loading Hospital History...</AdminCard>
      ) : page ? (
        <div className="grid gap-5 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)]">
          <AdminCard>
            <form onSubmit={saveContent}>
              <h2 className="mb-5 text-lg font-semibold text-slate-900">History content</h2>
              <label className="mb-5 block text-sm font-medium text-slate-700">
                Page title
                <input required maxLength={200} value={title} onChange={(event) => setTitle(event.target.value)} className={inputClassName} />
              </label>
              <label className="block text-sm font-medium text-slate-700">
                Hospital history story
                <textarea required maxLength={20000} value={body} onChange={(event) => setBody(event.target.value)} className={`${inputClassName} min-h-[420px] leading-7`} />
                <span className="mt-1 block text-xs font-normal text-slate-500">Separate paragraphs with a blank line.</span>
              </label>
              <div className="mt-5 flex justify-end">
                <AdminButton type="submit" disabled={savingContent}>{savingContent ? "Saving..." : "Save history"}</AdminButton>
              </div>
            </form>
          </AdminCard>

          <AdminCard className="h-fit">
            <form onSubmit={saveCoverImages}>
              <h2 className="mb-2 text-lg font-semibold text-slate-900">Header photos</h2>
              <p className="mb-5 text-sm leading-6 text-slate-600">Photos rotate automatically in the Hospital History header. Upload up to 10 photos total; new photos are added to the slideshow.</p>
              {existingCoverImages.length ? (
                <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {existingCoverImages.map((image, index) => (
                    <div key={`${image.url}-${index}`} className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={image.url} alt={`Hospital History slideshow photo ${index + 1}`} className="h-28 w-full object-cover" />
                      <button
                        type="button"
                        onClick={() => void removeCoverImage(index)}
                        disabled={savingCover || removingCoverIndex !== null}
                        className={`${removeButtonClassName} m-2 w-[calc(100%-1rem)]`}
                      >
                        {removingCoverIndex === index ? "Removing..." : "Remove"}
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <AdminEmptyState title="No Hospital History photos uploaded yet" />
              )}
              <label className="block text-sm font-medium text-slate-700">
                Add photos
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
                  multiple
                  disabled={remainingSlots === 0 || savingCover}
                  onChange={(event) => setCoverImages(Array.from(event.target.files ?? []).slice(0, remainingSlots))}
                  className={`${inputClassName} block file:mr-3 file:rounded-lg file:border-0 file:bg-violet-100 file:px-3 file:py-2 file:text-sm file:font-semibold file:text-violet-800 disabled:opacity-60`}
                />
              </label>
              <ImageAttributionFields files={coverImages} inputClassName={inputClassName} />
              <p className="mt-2 text-xs leading-5 text-slate-500">JPG, PNG, or WebP; maximum 5MB each. {remainingSlots} photo slot{remainingSlots === 1 ? "" : "s"} remaining.</p>
              {coverPreviews.length ? (
                <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {coverPreviews.map((url, index) => (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img key={url} src={url} alt={`Selected Hospital History photo ${index + 1}`} className="h-24 w-full rounded-lg border border-violet-200 object-cover" />
                  ))}
                </div>
              ) : null}
              <div className="mt-5 flex justify-end">
                <AdminButton type="submit" disabled={!coverImages.length || savingCover || coverImages.length > remainingSlots}>
                  {savingCover ? "Uploading..." : `Upload ${coverImages.length || ""} photo${coverImages.length === 1 ? "" : "s"}`}
                </AdminButton>
              </div>
            </form>
          </AdminCard>
        </div>
      ) : null}
    </AdminShell>
  );
}
