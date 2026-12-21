"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Images } from "lucide-react";
import { AdminShell } from "@/components/admin/admin-shell";
import { ImageAttributionFields } from "@/components/admin/image-attribution-fields";
import { AdminButton, AdminCard, AdminField } from "@/components/admin/ui";
import {
  getAdminKeyOfficials,
  updateKeyOfficial,
  type KeyOfficialItem,
} from "@/lib/api/key-officials";
import { useNotifications } from "@/components/providers/notification-provider";
import { appendImageAttributions } from "@/lib/image-attribution";

const emptyOfficialSlots: KeyOfficialItem["slug"][] = [
  "chief-of-hospital",
  "medical-service",
  "nursing-services",
  "out-patient-service",
];

const slotLabels: Record<KeyOfficialItem["slug"], string> = {
  "chief-of-hospital": "Chief of Hospital",
  "medical-service": "Head of Medical Service",
  "nursing-services": "Head of Nursing Services",
  "out-patient-service": "Head of Out-Patient Service",
};

export default function AdminKeyOfficialsPage() {
  const [officials, setOfficials] = useState<KeyOfficialItem[]>([]);
  const [photos, setPhotos] = useState<Record<string, File | null>>({});
  const [removePhotos, setRemovePhotos] = useState<Record<string, boolean>>({});
  const [isLoading, setIsLoading] = useState(true);
  const [savingSlug, setSavingSlug] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const { showSuccess, showError } = useNotifications();

  useEffect(() => {
    async function loadOfficials() {
      try {
        setOfficials(await getAdminKeyOfficials());
      } catch (loadError) {
        setError(loadError instanceof Error ? loadError.message : "Unable to load Key Officials.");
      } finally {
        setIsLoading(false);
      }
    }
    loadOfficials();
  }, []);

  function updateField(slug: KeyOfficialItem["slug"], field: "firstName" | "middleName" | "lastName" | "nameExtension" | "position" | "officialPosition", value: string) {
    setOfficials((current) => current.map((official) => official.slug === slug ? { ...official, [field]: value } : official));
  }

  async function saveOfficial(official: KeyOfficialItem) {
    setError("");
    setSuccess("");
    setSavingSlug(official.slug);
    try {
      const formData = new FormData();
      formData.append("firstName", official.firstName);
      formData.append("middleName", official.middleName);
      formData.append("lastName", official.lastName);
      formData.append("nameExtension", official.nameExtension);
      formData.append("position", official.position);
      if (official.slug !== "chief-of-hospital") {
        formData.append("officialPosition", official.officialPosition ?? "");
      }
      formData.append("removePhoto", String(removePhotos[official.slug] ?? false));
      const photo = photos[official.slug];
      if (photo) {
        formData.append("photo", photo);
        appendImageAttributions(formData, [photo]);
      }

      const saved = await updateKeyOfficial(official.slug, formData);
      setOfficials((current) => current.map((item) => item.slug === saved.slug ? saved : item));
      setPhotos((current) => ({ ...current, [official.slug]: null }));
      setRemovePhotos((current) => ({ ...current, [official.slug]: false }));
      const message = `${slotLabels[official.slug]} profile saved.`;
      setSuccess(message);
      showSuccess(message, "Saved");
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unable to save profile.";
      setError(message);
      showError(message, "Unable to save profile");
    } finally {
      setSavingSlug(null);
    }
  }

  return (
    <AdminShell title="Key Officials">
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="max-w-3xl text-sm leading-6 text-slate-600">
          Manage the four leadership profiles shown on the public Key Officials page.
        </p>
        <Link
          href="/admin/key-officials/slideshow"
          className="inline-flex min-h-9 shrink-0 items-center justify-center gap-2 self-start rounded-lg border border-violet-200 bg-white px-3.5 py-2 text-sm font-semibold text-violet-800 transition-colors hover:bg-violet-50 sm:self-auto"
        >
          <Images size={17} aria-hidden="true" />
          Manage header slideshow
        </Link>
      </div>

      {error ? <div role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{error}</div> : null}
      {success ? <div role="status" className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{success}</div> : null}

      {isLoading ? (
        <AdminCard role="status" aria-busy="true" className="py-8 text-center text-slate-600">Loading profiles...</AdminCard>
      ) : (
        <div className="grid items-start gap-4 xl:grid-cols-2">
          {emptyOfficialSlots.map((slug) => {
            const official = officials.find((item) => item.slug === slug);
            if (!official) return null;
            const photo = photos[slug];
            const isRemovingPhoto = removePhotos[slug] ?? false;
            return (
              <AdminCard key={slug} className="min-w-0">
                <form onSubmit={(event) => { event.preventDefault(); void saveOfficial(official); }}>
                  <h2 className="mb-4 text-base font-semibold text-slate-900">{slotLabels[slug]}</h2>
                  <div className="grid min-w-0 gap-4 sm:grid-cols-[140px_minmax(0,1fr)]">
                    <div className="min-w-0">
                      <div className="flex h-40 items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-slate-50">
                        {official.photoUrl && !isRemovingPhoto ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={official.photoUrl} alt={`Current photo for ${slotLabels[slug]}`} className="h-full w-full object-contain" />
                        ) : (
                          <span className="px-3 text-center text-sm text-slate-500">{photo ? photo.name : "No photo uploaded"}</span>
                        )}
                      </div>
                      <div className="mt-3">
                        <AdminField label="Profile photo" htmlFor={`photo-${slug}`}>
                          <input
                            id={`photo-${slug}`}
                            type="file"
                            accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
                            onChange={(event) => {
                              setPhotos((current) => ({ ...current, [slug]: event.target.files?.[0] ?? null }));
                              setRemovePhotos((current) => ({ ...current, [slug]: false }));
                            }}
                            className="block w-full min-w-0 text-xs text-slate-600 file:mb-1 file:mr-2 file:rounded-lg file:border-0 file:bg-violet-100 file:px-2 file:py-1.5 file:font-semibold file:text-violet-800"
                          />
                        </AdminField>
                      </div>
                      <ImageAttributionFields files={photo ? [photo] : []} />
                      {official.photoUrl ? (
                        <button type="button" onClick={() => { setRemovePhotos((current) => ({ ...current, [slug]: !isRemovingPhoto })); setPhotos((current) => ({ ...current, [slug]: null })); }} className="mt-2 rounded-lg border border-red-300 px-2.5 py-1.5 text-xs font-semibold text-red-800 hover:bg-red-50">
                          {isRemovingPhoto ? "Keep current photo" : "Remove current photo"}
                        </button>
                      ) : null}
                    </div>

                    <div className="min-w-0 space-y-3">
                      <AdminField label="First name" htmlFor={`first-name-${slug}`} required>
                        <input id={`first-name-${slug}`} required maxLength={100} value={official.firstName} onChange={(event) => updateField(slug, "firstName", event.target.value)} className="mt-2 w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2.5 text-slate-900 outline-none focus:border-violet-500 focus:bg-white" />
                      </AdminField>
                      <AdminField label="Middle name (optional)" htmlFor={`middle-name-${slug}`}>
                        <input id={`middle-name-${slug}`} maxLength={100} value={official.middleName} onChange={(event) => updateField(slug, "middleName", event.target.value)} className="mt-2 w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2.5 text-slate-900 outline-none focus:border-violet-500 focus:bg-white" />
                      </AdminField>
                      <AdminField label="Last name" htmlFor={`last-name-${slug}`} required>
                        <input id={`last-name-${slug}`} required maxLength={100} value={official.lastName} onChange={(event) => updateField(slug, "lastName", event.target.value)} className="mt-2 w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2.5 text-slate-900 outline-none focus:border-violet-500 focus:bg-white" />
                      </AdminField>
                      <AdminField label="Name extension (optional)" htmlFor={`name-extension-${slug}`}>
                        <input id={`name-extension-${slug}`} maxLength={30} value={official.nameExtension} onChange={(event) => updateField(slug, "nameExtension", event.target.value)} className="mt-2 w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2.5 text-slate-900 outline-none focus:border-violet-500 focus:bg-white" />
                      </AdminField>
                      <AdminField label={slug === "chief-of-hospital" ? "Position" : "Leadership role"} htmlFor={`position-${slug}`} required>
                        <input id={`position-${slug}`} required maxLength={200} value={official.position} onChange={(event) => updateField(slug, "position", event.target.value)} className="mt-2 w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2.5 text-slate-900 outline-none focus:border-violet-500 focus:bg-white" />
                      </AdminField>
                      {slug !== "chief-of-hospital" ? (
                        <AdminField label="Official position" htmlFor={`official-position-${slug}`} required>
                          <input id={`official-position-${slug}`} required maxLength={200} value={official.officialPosition ?? ""} onChange={(event) => updateField(slug, "officialPosition", event.target.value)} placeholder="e.g. Medical Specialist III" className="mt-2 w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2.5 text-slate-900 outline-none focus:border-violet-500 focus:bg-white" />
                        </AdminField>
                      ) : null}
                      <p className="text-xs leading-5 text-slate-500">JPG, PNG, or WebP, maximum 5MB. Saving a new photo replaces the current photo.</p>
                      <div className="flex justify-end pt-2">
                        <AdminButton type="submit" disabled={savingSlug === slug}>
                          {savingSlug === slug ? "Saving..." : "Save profile"}
                        </AdminButton>
                      </div>
                    </div>
                  </div>
                </form>
              </AdminCard>
            );
          })}
        </div>
      )}
    </AdminShell>
  );
}
