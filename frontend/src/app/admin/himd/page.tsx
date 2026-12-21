"use client";

import { ImageAttributionFields } from "@/components/admin/image-attribution-fields";
import Image from "next/image";
import Link from "next/link";
import { ClipboardPlus, Files, Stethoscope } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { AdminShell } from "@/components/admin/admin-shell";
import { AdminButton, AdminCard, AdminEmptyState, AdminModal } from "@/components/admin/ui";
import { useNotifications } from "@/components/providers/notification-provider";
import {
  getAdminHimdContent,
  getAdminHimdSlideshow,
  himdSectionLabels,
  himdSections,
  removeHimdImage,
  updateHimdContent,
  uploadHimdImages,
  uploadHimdOrganizationalChart,
  type HimdContent,
  type HimdSection,
  type HimdSlideshow,
} from "@/lib/api/himd";

type HimdForm = Pick<HimdContent, "title" | "officialEmail" | "generalInformation" | "highlights" | "clinicSchedule" | "organizationalStructureDescription">;
type HimdForms = Record<HimdSection, HimdForm>;
type HimdSections = Record<HimdSection, HimdContent>;

const sectionDetails: Record<HimdSection, { description: string; Icon: typeof ClipboardPlus }> = {
  admitting: { description: "Patient admission and registration", Icon: ClipboardPlus },
  opd: { description: "Outpatient records and services", Icon: Stethoscope },
  "him-service": { description: "Health information management", Icon: Files },
};

const inputClassName = "mt-2 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-violet-500";
const labelClassName = "block text-sm font-medium text-slate-700";
const removeButtonClassName = "inline-flex min-h-9 items-center justify-center rounded-lg border border-red-300 bg-white px-3 py-2 text-sm font-semibold text-red-700 hover:bg-red-50";

export default function AdminHimdPage() {
  const [sections, setSections] = useState<Partial<HimdSections>>({});
  const [forms, setForms] = useState<Partial<HimdForms>>({});
  const [slideshow, setSlideshow] = useState<HimdSlideshow | null>(null);
  const [activeSection, setActiveSection] = useState<HimdSection>("admitting");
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
  const content = sections[activeSection];
  const form = forms[activeSection];

  useEffect(() => {
    let active = true;
    async function loadContent() {
      try {
        const [items, sharedSlideshow] = await Promise.all([
          Promise.all(himdSections.map((section) => getAdminHimdContent(section))),
          getAdminHimdSlideshow(),
        ]);
        if (!active) return;
        const nextSections = {} as HimdSections;
        const nextForms = {} as HimdForms;
        for (const item of items) {
          nextSections[item.section] = item;
          nextForms[item.section] = {
            title: item.title,
            officialEmail: item.officialEmail,
            generalInformation: item.generalInformation,
            highlights: item.highlights,
            clinicSchedule: item.clinicSchedule,
            organizationalStructureDescription: item.organizationalStructureDescription,
          };
        }
        setSections(nextSections);
        setForms(nextForms);
        setSlideshow(sharedSlideshow);
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : "Unable to load HIMD content.");
      } finally {
        if (active) setIsLoading(false);
      }
    }
    void loadContent();
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!isPhotoModalOpen) return;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = "";
    };
  }, [isPhotoModalOpen]);

  function updateForm(patch: Partial<HimdForm>) {
    setForms((current) => ({
      ...current,
      [activeSection]: { ...current[activeSection], ...patch } as HimdForm,
    }));
  }

  function setSectionContent(item: HimdContent) {
    setSections((current) => ({ ...current, [item.section]: item }));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!form) return;
    setError("");
    setIsSaving(true);
    try {
      const saved = await updateHimdContent(activeSection, form);
      setSectionContent(saved);
      setForms((current) => ({ ...current, [activeSection]: {
        title: saved.title,
        officialEmail: saved.officialEmail,
        generalInformation: saved.generalInformation,
        highlights: saved.highlights,
        clinicSchedule: saved.clinicSchedule,
        organizationalStructureDescription: saved.organizationalStructureDescription,
      } }));
      showSuccess(`${himdSectionLabels[activeSection]} content updated.`, "Saved");
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unable to save HIMD content.";
      setError(message);
      showError(message, "Unable to save");
    } finally {
      setIsSaving(false);
    }
  }

  async function handleUploadImages() {
    if (!selectedImages.length) return;
    setError("");
    setIsUploading(true);
    try {
      setSlideshow(await uploadHimdImages(selectedImages));
      setSelectedImages([]);
      showSuccess("HIMD slideshow photos uploaded.", "Gallery updated");
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unable to upload HIMD photos.";
      setError(message);
      showError(message, "Upload failed");
    } finally {
      setIsUploading(false);
    }
  }

  async function handleUploadChart() {
    if (!selectedChartImage) return;
    setError("");
    setIsUploadingChart(true);
    try {
      setSectionContent(await uploadHimdOrganizationalChart(activeSection, selectedChartImage));
      setSelectedChartImage(null);
      showSuccess(`${himdSectionLabels[activeSection]} organizational chart uploaded.`, "Chart updated");
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unable to upload HIMD organizational chart.";
      setError(message);
      showError(message, "Chart upload failed");
    } finally {
      setIsUploadingChart(false);
    }
  }

  async function handleRemoveImage(index: number) {
    if (!window.confirm("Remove this photo from the shared HIMD slideshow?")) return;
    setError("");
    setRemovingImage(index);
    try {
      setSlideshow(await removeHimdImage(index));
      showSuccess("Photo removed from the slideshow.", "Photo removed");
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unable to remove the photo.";
      setError(message);
      showError(message, "Unable to remove photo");
    } finally {
      setRemovingImage(null);
    }
  }

  if (isLoading) {
    return <AdminShell title="Health Information Management Department"><AdminCard className="text-slate-600">Loading HIMD content...</AdminCard></AdminShell>;
  }

  return (
    <AdminShell title="Health Information Management Department">
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="max-w-3xl text-sm leading-6 text-slate-600">Manage separate content for Admitting, OPD, and HIM Service, with one shared slideshow.</p>
          <div className="flex flex-wrap gap-2">
            <AdminButton type="button" variant="secondary" onClick={() => setIsPhotoModalOpen(true)} disabled={!slideshow}>Header photos ({slideshow?.coverImages.length ?? 0}/30)</AdminButton>
            <Link href="/himd" target="_blank" className="inline-flex min-h-9 items-center justify-center rounded-lg border border-violet-200 bg-white px-3.5 py-2 text-sm font-semibold text-violet-800 hover:bg-violet-50">Preview public page</Link>
          </div>
        </div>

        {error && !content ? <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div> : null}

        <div className="overflow-x-auto pb-1">
          <div role="tablist" aria-label="HIMD sections" className="flex min-w-max gap-2">
            {himdSections.map((section) => {
              const { Icon, description } = sectionDetails[section];
              const isActive = activeSection === section;
              return (
                <button
                  key={section}
                  id={`admin-himd-tab-${section}`}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  aria-controls={`admin-himd-panel-${section}`}
                  onClick={() => { setActiveSection(section); setSelectedChartImage(null); setError(""); }}
                  className={`flex min-h-16 min-w-[220px] shrink-0 items-center gap-3 rounded-lg border px-4 py-2.5 text-left text-sm font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-700 ${isActive ? "border-violet-700 bg-violet-700 text-white" : "border-slate-200 bg-white text-slate-700 hover:border-violet-200 hover:bg-violet-50"}`}
                >
                  <Icon size={18} aria-hidden="true" />
                  <span>
                    <span className="block">{himdSectionLabels[section]}</span>
                    <span className={`mt-1 block text-xs font-normal ${isActive ? "text-violet-100" : "text-slate-500"}`}>{description}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {!content || !form ? (
          <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-800">{error || "HIMD content is unavailable."}</div>
        ) : (
          <section id={`admin-himd-panel-${activeSection}`} role="tabpanel" aria-labelledby={`admin-himd-tab-${activeSection}`} className="space-y-5">
            <form onSubmit={handleSubmit} className="space-y-5">
              <AdminCard>
                <h2 className="text-lg font-semibold text-slate-900">{himdSectionLabels[activeSection]} information</h2>
                <label className={`${labelClassName} mt-5`}>Page title<input value={form.title} onChange={(event) => updateForm({ title: event.target.value })} maxLength={200} required className={inputClassName} /></label>
                {activeSection === "him-service" ? (
                  <label className={`${labelClassName} mt-5`}>Official email<input type="email" value={form.officialEmail} onChange={(event) => updateForm({ officialEmail: event.target.value })} maxLength={254} placeholder="him.service@hospital.gov.ph" className={inputClassName} /></label>
                ) : null}
                <label className={`${labelClassName} mt-5`}>General information<textarea value={form.generalInformation} onChange={(event) => updateForm({ generalInformation: event.target.value })} maxLength={10000} rows={6} className={inputClassName} /></label>
                <label className={`${labelClassName} mt-5`}>Organizational structure description<textarea value={form.organizationalStructureDescription} onChange={(event) => updateForm({ organizationalStructureDescription: event.target.value })} maxLength={3000} rows={3} className={inputClassName} /></label>
              </AdminCard>

              <AdminCard>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div><h2 className="text-lg font-semibold text-slate-900">Services</h2><p className="mt-1 text-sm text-slate-600">Add services for the {himdSectionLabels[activeSection]} section.</p></div>
                  <AdminButton type="button" variant="secondary" onClick={() => updateForm({ highlights: [...form.highlights, { title: "", description: "" }] })} disabled={form.highlights.length >= 30}>Add service</AdminButton>
                </div>
                {form.highlights.length ? (
                  <div className="mt-4 space-y-4">{form.highlights.map((item, index) => (
                    <div key={index} className="grid gap-3 rounded-xl border border-slate-200 p-4 md:grid-cols-[1fr_1.5fr_auto] md:items-start">
                      <label className={labelClassName}>Service title<input value={item.title} onChange={(event) => updateForm({ highlights: form.highlights.map((highlight, itemIndex) => itemIndex === index ? { ...highlight, title: event.target.value } : highlight) })} maxLength={200} required className={inputClassName} /></label>
                      <label className={labelClassName}>Description<textarea value={item.description} onChange={(event) => updateForm({ highlights: form.highlights.map((highlight, itemIndex) => itemIndex === index ? { ...highlight, description: event.target.value } : highlight) })} maxLength={1000} rows={2} className={inputClassName} /></label>
                      <button type="button" onClick={() => updateForm({ highlights: form.highlights.filter((_, itemIndex) => itemIndex !== index) })} className={`${removeButtonClassName} mt-6`}>Remove</button>
                    </div>
                  ))}</div>
                ) : <p className="mt-4 rounded-xl border border-dashed border-slate-300 p-5 text-sm text-slate-500">No services added yet.</p>}
              </AdminCard>

              <AdminCard>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div><h2 className="text-lg font-semibold text-slate-900">Service schedule</h2><p className="mt-1 text-sm text-slate-600">Publish {himdSectionLabels[activeSection]} service days and hours.</p></div>
                  <AdminButton type="button" variant="secondary" onClick={() => updateForm({ clinicSchedule: [...form.clinicSchedule, { clinic: "", days: "", hours: "", notes: "" }] })} disabled={form.clinicSchedule.length >= 100}>Add schedule</AdminButton>
                </div>
                {form.clinicSchedule.length ? (
                  <div className="mt-4 space-y-4">{form.clinicSchedule.map((item, index) => (
                    <div key={index} className="grid gap-3 rounded-xl border border-slate-200 p-4 sm:grid-cols-2 lg:grid-cols-4">
                      {([["clinic", "Service"], ["days", "Days"], ["hours", "Hours"], ["notes", "Notes"]] as const).map(([field, label]) => (
                        <label key={field} className={labelClassName}>{label}<input value={item[field]} onChange={(event) => updateForm({ clinicSchedule: form.clinicSchedule.map((schedule, itemIndex) => itemIndex === index ? { ...schedule, [field]: event.target.value } : schedule) })} className={inputClassName} maxLength={field === "notes" ? 500 : 200} required={field === "clinic"} /></label>
                      ))}
                      <button type="button" onClick={() => updateForm({ clinicSchedule: form.clinicSchedule.filter((_, itemIndex) => itemIndex !== index) })} className={`${removeButtonClassName} justify-self-start lg:col-span-4`}>Remove schedule</button>
                    </div>
                  ))}</div>
                ) : <p className="mt-4 rounded-xl border border-dashed border-slate-300 p-5 text-sm text-slate-500">No schedule added yet.</p>}
              </AdminCard>

              {error ? <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div> : null}
              <div className="flex justify-end"><AdminButton type="submit" disabled={isSaving}>{isSaving ? "Saving..." : `Save ${himdSectionLabels[activeSection]} content`}</AdminButton></div>
            </form>

            <AdminCard>
              <h2 className="text-lg font-semibold text-slate-900">{himdSectionLabels[activeSection]} organizational chart</h2>
              <p className="mt-1 text-sm text-slate-600">This chart is stored separately for the selected HIMD section. JPG, PNG, WebP, or SVG are accepted.</p>
              {content.organizationalChartImageUrl ? (
                <div className="mt-4 overflow-hidden rounded-xl border border-slate-200 bg-slate-50 p-2">
                  <Image src={content.organizationalChartImageUrl} alt={`${himdSectionLabels[activeSection]} organizational chart`} width={1200} height={900} unoptimized className="mx-auto max-h-72 w-full object-contain" />
                </div>
              ) : <p className="mt-4 rounded-xl border border-dashed border-slate-300 p-4 text-sm text-slate-500">No chart uploaded yet.</p>}
              <label className={`${labelClassName} mt-4`}>{content.organizationalChartImageUrl ? "Replace chart image" : "Upload chart image"}<input type="file" accept=".jpg,.jpeg,.png,.webp,.svg,image/jpeg,image/png,image/webp,image/svg+xml" disabled={isUploadingChart} onChange={(event) => { setSelectedChartImage(event.target.files?.[0] ?? null); event.currentTarget.value = ""; }} className={`${inputClassName} file:mr-3 file:rounded-lg file:border-0 file:bg-violet-100 file:px-3 file:py-2 file:text-sm file:font-semibold file:text-violet-800`} /></label>
              <ImageAttributionFields files={selectedChartImage ? [selectedChartImage] : []} />
              {selectedChartImage ? <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-lg bg-violet-50 px-3 py-2 text-sm"><span className="text-violet-900">{selectedChartImage.name}</span><AdminButton type="button" onClick={() => void handleUploadChart()} disabled={isUploadingChart}>{isUploadingChart ? "Uploading..." : "Upload chart"}</AdminButton></div> : null}
            </AdminCard>
          </section>
        )}
      </div>

      <AdminModal open={isPhotoModalOpen && Boolean(slideshow)} size="lg" closeOnOutsideClick={false} title="Header photos" onClose={() => {
        if (!isUploading && !isUploadingChart && removingImage === null) setIsPhotoModalOpen(false);
      }}>
        {slideshow ? (
          <div>
            <p className="text-sm leading-6 text-slate-600">One slideshow is shared across Admitting, OPD, and HIM Service. Upload up to 30 JPG, PNG, or WebP images.</p>
            <label className={`${labelClassName} mt-4`}>Add photos<input type="file" accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp" multiple disabled={isUploading || slideshow.coverImages.length >= 30} onChange={(event) => setSelectedImages(Array.from(event.target.files ?? []))} className={`${inputClassName} file:mr-3 file:rounded-lg file:border-0 file:bg-violet-100 file:px-3 file:py-2 file:text-sm file:font-semibold file:text-violet-800`} /></label>
            <ImageAttributionFields files={selectedImages} />
            {selectedImages.length ? <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-lg bg-violet-50 px-3 py-2 text-sm"><span className="text-violet-900">{selectedImages.length} photo(s) selected</span><AdminButton type="button" onClick={() => void handleUploadImages()} disabled={isUploading || selectedImages.length + slideshow.coverImages.length > 30}>{isUploading ? "Uploading..." : "Upload photos"}</AdminButton></div> : null}
            {selectedImages.length > 0 && selectedImages.length + slideshow.coverImages.length > 30 ? <p role="alert" className="mt-2 text-sm text-red-700">Remove existing photos or select fewer files. Maximum is 30 shared photos.</p> : null}
            {slideshow.coverImages.length ? (
              <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">{slideshow.coverImages.map((image, index) => (
                <div key={`${image.url}-${index}`} className="overflow-hidden rounded-xl border border-slate-200">
                  <Image src={image.url} alt={`HIMD slideshow image ${index + 1}`} width={500} height={300} unoptimized className="h-28 w-full object-cover" />
                  <button type="button" onClick={() => void handleRemoveImage(index)} disabled={removingImage === index} className={`${removeButtonClassName} m-2 w-[calc(100%-1rem)]`}>{removingImage === index ? "Removing..." : "Remove photo"}</button>
                </div>
              ))}</div>
            ) : <AdminEmptyState title="No shared slideshow photos uploaded yet" />}
            {error ? <div role="alert" className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div> : null}
            <div className="mt-6 flex justify-end border-t border-slate-200 pt-5">
              <AdminButton type="button" variant="secondary" onClick={() => setIsPhotoModalOpen(false)} disabled={isUploading || isUploadingChart || removingImage !== null}>Done</AdminButton>
            </div>
          </div>
        ) : null}
      </AdminModal>
    </AdminShell>
  );
}
