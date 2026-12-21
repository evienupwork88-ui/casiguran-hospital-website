"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ImageAttributionFields } from "@/components/admin/image-attribution-fields";
import { AdminShell } from "@/components/admin/admin-shell";
import { AdminButton, AdminCard, AdminModal } from "@/components/admin/ui";
import { useNotifications } from "@/components/providers/notification-provider";

export type DepartmentHighlight = { title: string; description: string };
export type DepartmentSchedule = { clinic: string; days: string; hours: string; notes: string };

export type DepartmentContent = {
  title: string;
  coverImages: { url: string }[];
  organizationalChartImageUrl: string | null;
  generalInformation: string;
  highlights: DepartmentHighlight[];
  clinicSchedule: DepartmentSchedule[];
  organizationalStructureDescription: string;
  updatedAt?: string;
  updatedBy?: string | null;
};

type DepartmentForm = Pick<DepartmentContent, "title" | "generalInformation" | "highlights" | "clinicSchedule" | "organizationalStructureDescription">;

type DepartmentEditorProps<T extends DepartmentContent> = {
  name: string;
  defaultTitle: string;
  publicPath: string;
  getContent: () => Promise<T>;
  updateContent: (input: DepartmentForm) => Promise<T>;
  uploadImages: (files: File[]) => Promise<T>;
  removeImage: (index: number) => Promise<T>;
  uploadChart: (file: File) => Promise<T>;
  removeConfirmationText?: string;
  clearSelectedChartOnOpen?: boolean;
  multilineHighlightDescription?: boolean;
};

const inputClassName = "mt-2 w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2.5 text-slate-900 outline-none transition focus:border-violet-500 focus:bg-white";
const labelClassName = "block text-sm font-medium text-slate-700";

export function DepartmentEditor<T extends DepartmentContent>({
  name,
  defaultTitle,
  publicPath,
  getContent,
  updateContent,
  uploadImages,
  removeImage,
  uploadChart,
  removeConfirmationText,
  clearSelectedChartOnOpen = true,
  multilineHighlightDescription = true,
}: DepartmentEditorProps<T>) {
  const [content, setContent] = useState<T | null>(null);
  const [form, setForm] = useState<DepartmentForm>({
    title: defaultTitle,
    generalInformation: "",
    highlights: [],
    clinicSchedule: [],
    organizationalStructureDescription: "",
  });
  const [selectedImages, setSelectedImages] = useState<File[]>([]);
  const [selectedChartImage, setSelectedChartImage] = useState<File | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [isUploadingChart, setIsUploadingChart] = useState(false);
  const [removingImage, setRemovingImage] = useState<number | null>(null);
  const [isPhotoModalOpen, setIsPhotoModalOpen] = useState(false);
  const [error, setError] = useState("");
  const { showSuccess, showError } = useNotifications();

  useEffect(() => {
    let active = true;
    async function loadContent() {
      try {
        const data = await getContent();
        if (!active) return;
        setContent(data);
        setForm({
          title: data.title,
          generalInformation: data.generalInformation,
          highlights: data.highlights,
          clinicSchedule: data.clinicSchedule,
          organizationalStructureDescription: data.organizationalStructureDescription,
        });
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : `Unable to load ${name} content.`);
      } finally {
        if (active) setIsLoading(false);
      }
    }
    void loadContent();
    return () => { active = false; };
  }, [getContent, name]);

  useEffect(() => {
    if (!isPhotoModalOpen) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && !isUploading && !isUploadingChart && removingImage === null) setIsPhotoModalOpen(false);
    }
    document.addEventListener("keydown", handleKeyDown);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = "";
    };
  }, [isPhotoModalOpen, isUploading, isUploadingChart, removingImage]);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setIsSaving(true);
    try {
      const saved = await updateContent(form);
      setContent(saved);
      setForm({
        title: saved.title,
        generalInformation: saved.generalInformation,
        highlights: saved.highlights,
        clinicSchedule: saved.clinicSchedule,
        organizationalStructureDescription: saved.organizationalStructureDescription,
      });
      showSuccess(`${name} page updated.`, "Saved");
    } catch (err) {
      const message = err instanceof Error ? err.message : `Unable to save ${name} content.`;
      setError(message);
      showError(message, "Unable to save");
    } finally {
      setIsSaving(false);
    }
  }

  async function handleUpload() {
    if (!selectedImages.length) return;
    setError("");
    setIsUploading(true);
    try {
      setContent(await uploadImages(selectedImages));
      setSelectedImages([]);
      showSuccess(`${name} photos uploaded.`, "Gallery updated");
    } catch (err) {
      const message = err instanceof Error ? err.message : `Unable to upload ${name} photos.`;
      setError(message);
      showError(message, "Upload failed");
    } finally {
      setIsUploading(false);
    }
  }

  async function handleChartImageUpload() {
    if (!selectedChartImage) return;
    setError("");
    setIsUploadingChart(true);
    try {
      setContent(await uploadChart(selectedChartImage));
      setSelectedChartImage(null);
      showSuccess(`${name} organizational chart uploaded.`, "Chart updated");
    } catch (err) {
      const message = err instanceof Error ? err.message : `Unable to upload the ${name} organizational chart.`;
      setError(message);
      showError(message, "Chart upload failed");
    } finally {
      setIsUploadingChart(false);
    }
  }

  async function handleRemoveImage(index: number) {
    if (!window.confirm(removeConfirmationText ?? `Remove this photo from the ${name} slideshow?`)) return;
    setError("");
    setRemovingImage(index);
    try {
      setContent(await removeImage(index));
      showSuccess(`Photo removed from the ${name} gallery.`, "Photo removed");
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unable to remove the photo.";
      setError(message);
      showError(message, "Unable to remove photo");
    } finally {
      setRemovingImage(null);
    }
  }

  function updateHighlight(index: number, field: "title" | "description", value: string) {
    setForm((current) => ({
      ...current,
      highlights: current.highlights.map((item, itemIndex) => itemIndex === index ? { ...item, [field]: value } : item),
    }));
  }

  function updateSchedule(index: number, field: "clinic" | "days" | "hours" | "notes", value: string) {
    setForm((current) => ({
      ...current,
      clinicSchedule: current.clinicSchedule.map((item, itemIndex) => itemIndex === index ? { ...item, [field]: value } : item),
    }));
  }

  return (
    <AdminShell title={name}>
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="max-w-2xl text-sm leading-6 text-slate-600">Edit {name} information, services, and hours here.</p>
          <div className="flex flex-wrap gap-2">
            <Link href={publicPath} target="_blank" className="inline-flex min-h-9 items-center justify-center rounded-lg border border-violet-200 bg-white px-3.5 py-2 text-sm font-semibold text-violet-800 hover:bg-violet-50">Preview public page</Link>
          </div>
        </div>

        {isLoading ? (
          <AdminCard className="text-slate-600">Loading {name} content...</AdminCard>
        ) : error && !content ? (
          <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-800">{error}</div>
        ) : content ? (
          <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_280px]">
            <form id="department-editor-form" onSubmit={handleSubmit} className="min-w-0 space-y-5">
              <AdminCard>
                <h2 className="text-lg font-semibold text-slate-900">Page information</h2>
                <label className={`${labelClassName} mt-5`}>Page title<input value={form.title} onChange={(event) => setForm((current) => ({ ...current, title: event.target.value }))} maxLength={200} required className={inputClassName} /></label>
                <label className={`${labelClassName} mt-5`}>General information<textarea value={form.generalInformation} onChange={(event) => setForm((current) => ({ ...current, generalInformation: event.target.value }))} maxLength={10000} rows={6} className={inputClassName} /></label>
                <label className={`${labelClassName} mt-5`}>Organizational structure description<textarea value={form.organizationalStructureDescription} onChange={(event) => setForm((current) => ({ ...current, organizationalStructureDescription: event.target.value }))} maxLength={3000} rows={3} className={inputClassName} /></label>
              </AdminCard>

              <AdminCard>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div><h2 className="text-lg font-semibold text-slate-900">{name} services</h2><p className="mt-1 text-sm text-slate-600">Add the services visitors should know about.</p></div>
                  <AdminButton type="button" variant="secondary" onClick={() => setForm((current) => ({ ...current, highlights: [...current.highlights, { title: "", description: "" }] }))} disabled={form.highlights.length >= 30}>Add service</AdminButton>
                </div>
                {form.highlights.length ? (
                  <div className="mt-4 space-y-4">{form.highlights.map((item, index) => (
                    <div key={index} className="grid gap-3 rounded-xl border border-slate-200 p-4 md:grid-cols-[1fr_1.5fr_auto] md:items-start">
                      <label className={labelClassName}>Service title<input value={item.title} onChange={(event) => updateHighlight(index, "title", event.target.value)} maxLength={200} required className={inputClassName} /></label>
                      <label className={labelClassName}>Description{multilineHighlightDescription ? <textarea value={item.description} onChange={(event) => updateHighlight(index, "description", event.target.value)} maxLength={1000} rows={2} className={inputClassName} /> : <input value={item.description} onChange={(event) => updateHighlight(index, "description", event.target.value)} maxLength={1000} className={inputClassName} />}</label>
                      <AdminButton type="button" variant="ghost" onClick={() => setForm((current) => ({ ...current, highlights: current.highlights.filter((_, itemIndex) => itemIndex !== index) }))} className="mt-6 text-red-700">Remove</AdminButton>
                    </div>
                  ))}</div>
                ) : <p className="mt-4 rounded-xl border border-dashed border-slate-300 p-5 text-sm text-slate-500">No services added yet.</p>}
              </AdminCard>

              <AdminCard>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div><h2 className="text-lg font-semibold text-slate-900">Service schedule</h2><p className="mt-1 text-sm text-slate-600">Publish {name} service days and hours.</p></div>
                  <AdminButton type="button" variant="secondary" onClick={() => setForm((current) => ({ ...current, clinicSchedule: [...current.clinicSchedule, { clinic: "", days: "", hours: "", notes: "" }] }))} disabled={form.clinicSchedule.length >= 100}>Add schedule</AdminButton>
                </div>
                {form.clinicSchedule.length ? (
                  <div className="mt-4 space-y-4">{form.clinicSchedule.map((item, index) => (
                    <div key={index} className="grid gap-3 rounded-xl border border-slate-200 p-4 sm:grid-cols-2 lg:grid-cols-4">
                      {([["clinic", "Service"], ["days", "Days"], ["hours", "Hours"], ["notes", "Notes"]] as const).map(([field, label]) => (
                        <label key={field} className={labelClassName}>{label}<input value={item[field]} onChange={(event) => updateSchedule(index, field, event.target.value)} className={inputClassName} maxLength={field === "notes" ? 500 : 200} required={field === "clinic"} /></label>
                      ))}
                      <AdminButton type="button" variant="ghost" onClick={() => setForm((current) => ({ ...current, clinicSchedule: current.clinicSchedule.filter((_, itemIndex) => itemIndex !== index) }))} className="justify-self-start text-red-700 lg:col-span-4">Remove schedule</AdminButton>
                    </div>
                  ))}</div>
                ) : <p className="mt-4 rounded-xl border border-dashed border-slate-300 p-5 text-sm text-slate-500">No schedule added yet.</p>}
              </AdminCard>

              {error ? <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div> : null}
            </form>

            <aside className="lg:sticky lg:top-5 lg:self-start">
              <AdminCard>
                <h2 className="text-lg font-semibold text-slate-900">Photos and chart</h2>
                <p className="mt-1 text-sm text-slate-600">Manage the public slideshow and {name} organizational chart.</p>
                <AdminButton type="button" variant="secondary" onClick={() => { setSelectedImages([]); if (clearSelectedChartOnOpen) setSelectedChartImage(null); setError(""); setIsPhotoModalOpen(true); }} className="mt-4 w-full">Manage photos ({content.coverImages.length}/10)</AdminButton>
                <AdminButton type="submit" form="department-editor-form" disabled={isSaving} className="mt-3 w-full">{isSaving ? "Saving..." : `Save ${name} content`}</AdminButton>
                <Link href={publicPath} target="_blank" className="mt-3 block text-center text-sm font-semibold text-violet-700 hover:underline">Preview public page</Link>
              </AdminCard>
            </aside>
          </div>
        ) : null}
      </div>

      <AdminModal open={isPhotoModalOpen && Boolean(content)} size="lg" closeOnOutsideClick={false} title={`Manage ${name} photos`} onClose={() => {
        if (!isUploading && !isUploadingChart && removingImage === null) setIsPhotoModalOpen(false);
      }}>
        {content ? (
          <div>
            <section className="mb-6 rounded-xl border border-slate-200 p-4 sm:p-5">
              <h3 className="font-semibold text-slate-900">{name} organizational chart</h3>
              <p className="mt-1 text-sm leading-6 text-slate-600">This chart is specific to {name} and is separate from the hospital-wide organizational chart.</p>
              {content.organizationalChartImageUrl ? (
                <div className="mt-4 overflow-hidden rounded-xl border border-slate-200 bg-slate-50 p-2">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={content.organizationalChartImageUrl} alt={`Current ${name} organizational chart`} className="mx-auto max-h-64 w-full object-contain" />
                </div>
              ) : <p className="mt-4 rounded-xl border border-dashed border-slate-300 p-4 text-sm text-slate-500">No {name} organizational chart uploaded yet.</p>}
              <label className={`${labelClassName} mt-4`}>{content.organizationalChartImageUrl ? "Replace chart image" : "Upload chart image"}<input type="file" accept=".jpg,.jpeg,.png,.webp,.svg,image/jpeg,image/png,image/webp,image/svg+xml" disabled={isUploadingChart} onChange={(event) => { setSelectedChartImage(event.target.files?.[0] ?? null); event.currentTarget.value = ""; }} className={`${inputClassName} file:mr-3 file:rounded-lg file:border-0 file:bg-violet-100 file:px-3 file:py-2 file:text-sm file:font-semibold file:text-violet-800`} /><span className="mt-2 block text-xs font-normal text-slate-500">JPG, PNG, WebP, or SVG. SVG stays sharp when enlarged. Uploading replaces only the {name} chart.</span></label>
              <ImageAttributionFields files={selectedChartImage ? [selectedChartImage] : []} />
              {selectedChartImage ? <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-lg bg-violet-50 px-3 py-2 text-sm"><span className="text-violet-900">{selectedChartImage.name}</span><AdminButton type="button" onClick={() => void handleChartImageUpload()} disabled={isUploadingChart || isUploading}>{isUploadingChart ? "Uploading..." : "Upload chart"}</AdminButton></div> : null}
            </section>
            <p className="mt-3 text-sm leading-6 text-slate-600">Upload up to 10 JPG, PNG, or WebP photos. They rotate automatically on the public page.</p>
            <label className={`${labelClassName} mt-4`}>Add photos<input type="file" accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp" multiple disabled={isUploading || content.coverImages.length >= 10} onChange={(event) => setSelectedImages(Array.from(event.target.files ?? []))} className={`${inputClassName} file:mr-3 file:rounded-lg file:border-0 file:bg-violet-100 file:px-3 file:py-2 file:text-sm file:font-semibold file:text-violet-800`} /><span className="mt-2 block text-xs font-normal text-slate-500">Each image follows the configured image upload size limit.</span></label>
            <ImageAttributionFields files={selectedImages} />
            {selectedImages.length ? <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-lg bg-violet-50 px-3 py-2 text-sm"><span className="text-violet-900">{selectedImages.length} photo(s) selected</span><AdminButton type="button" onClick={() => void handleUpload()} disabled={isUploading || selectedImages.length + content.coverImages.length > 10}>{isUploading ? "Uploading..." : "Upload photos"}</AdminButton></div> : null}
            {selectedImages.length + content.coverImages.length > 10 ? <p role="alert" className="mt-2 text-sm text-red-700">Remove existing photos or select fewer files. Maximum is 10.</p> : null}
            {content.coverImages.length ? <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3">{content.coverImages.map((image, index) => (
              <div key={`${image.url}-${index}`} className="relative overflow-hidden rounded-xl border border-slate-200">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={image.url} alt={`${name} slideshow image ${index + 1}`} className="h-28 w-full object-cover" />
                <span className="absolute left-2 top-2 rounded-full bg-slate-950/70 px-2 py-1 text-xs font-semibold text-white">{index + 1}</span>
                <button type="button" onClick={() => void handleRemoveImage(index)} disabled={removingImage !== null || isUploading} className="absolute right-2 top-2 rounded-full bg-red-700 px-2.5 py-1 text-xs font-semibold text-white hover:bg-red-800 disabled:opacity-50">{removingImage === index ? "Removing..." : "Remove"}</button>
              </div>
            ))}</div> : <p className="mt-5 rounded-xl border border-dashed border-slate-300 p-5 text-sm text-slate-500">No photos uploaded.</p>}
            {error ? <div role="alert" className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div> : null}
          </div>
        ) : null}
      </AdminModal>
    </AdminShell>
  );
}
