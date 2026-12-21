"use client";

import { ImageAttributionFields } from "@/components/admin/image-attribution-fields";

import Image from "next/image";
import { useEffect, useState } from "react";
import { AdminShell } from "@/components/admin/admin-shell";
import { AdminBadge, AdminButton, AdminCard, AdminEmptyState, AdminField } from "@/components/admin/ui";
import { useNotifications } from "@/components/providers/notification-provider";
import {
  getAdminHomeGallery,
  removeHomeGalleryImage,
  reorderHomeGalleryImages,
  uploadHomeGalleryImages,
  type HomeGallery,
} from "@/lib/api/home-gallery";

export default function AdminHomeGalleryPage() {
  const [gallery, setGallery] = useState<HomeGallery | null>(null);
  const [selectedImages, setSelectedImages] = useState<File[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isUploading, setIsUploading] = useState(false);
  const [isReordering, setIsReordering] = useState(false);
  const [removingImage, setRemovingImage] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const { showSuccess, showError } = useNotifications();

  useEffect(() => {
    let active = true;
    getAdminHomeGallery()
      .then((item) => {
        if (active) setGallery(item);
      })
      .catch((loadError: unknown) => {
        if (active) setError(loadError instanceof Error ? loadError.message : "Unable to load homepage gallery.");
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => { active = false; };
  }, []);

  async function handleUpload() {
    if (!selectedImages.length) return;
    setError("");
    setSuccess("");
    setIsUploading(true);
    try {
      setGallery(await uploadHomeGalleryImages(selectedImages));
      setSelectedImages([]);
      setSuccess("Homepage gallery photos uploaded.");
      showSuccess("Homepage gallery photos uploaded.", "Gallery updated");
    } catch (uploadError) {
      const message = uploadError instanceof Error ? uploadError.message : "Unable to upload gallery photos.";
      setError(message);
      showError(message, "Upload failed");
    } finally {
      setIsUploading(false);
    }
  }

  async function handleRemove(index: number) {
    if (!window.confirm("Remove this photo from the homepage gallery?")) return;
    setError("");
    setSuccess("");
    setRemovingImage(index);
    try {
      setGallery(await removeHomeGalleryImage(index));
      setSuccess("Photo removed from the homepage gallery.");
      showSuccess("Photo removed from the homepage gallery.", "Photo removed");
    } catch (removeError) {
      const message = removeError instanceof Error ? removeError.message : "Unable to remove the photo.";
      setError(message);
      showError(message, "Unable to remove photo");
    } finally {
      setRemovingImage(null);
    }
  }

  async function moveImage(index: number, offset: -1 | 1) {
    if (!gallery) return;
    const target = index + offset;
    if (target < 0 || target >= gallery.images.length) return;
    const order = gallery.images.map((_, currentIndex) => currentIndex);
    [order[index], order[target]] = [order[target], order[index]];
    setError("");
    setSuccess("");
    setIsReordering(true);
    try {
      setGallery(await reorderHomeGalleryImages(order));
      setSuccess("Photo order updated.");
    } catch (reorderError) {
      const message = reorderError instanceof Error ? reorderError.message : "Unable to reorder gallery photos.";
      setError(message);
      showError(message, "Unable to reorder photos");
    } finally {
      setIsReordering(false);
    }
  }

  if (isLoading) {
    return <AdminShell title="Homepage Gallery"><AdminCard className="py-8 text-center text-slate-600">Loading homepage gallery...</AdminCard></AdminShell>;
  }

  return (
    <AdminShell title="Homepage Gallery">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-3xl text-sm leading-6 text-slate-600">
          Manage the photos shown in the homepage gallery.
        </p>
        <a href="/" target="_blank" rel="noreferrer" className="inline-flex min-h-9 shrink-0 items-center justify-center rounded-lg border border-violet-200 bg-white px-3.5 py-2 text-sm font-semibold text-violet-800 transition-colors hover:bg-violet-50">
          Preview homepage
        </a>
      </div>

      {error ? <div role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{error}</div> : null}
      {success ? <div role="status" className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{success}</div> : null}

      <AdminCard className="mb-4">
        <div className="mb-4">
          <h2 className="text-base font-semibold text-slate-900">Homepage photos</h2>
          <p className="mt-1 text-sm text-slate-600">Upload up to 30 JPG, PNG, or WebP images, then arrange them in display order.</p>
        </div>
        <div className="mt-4">
          <AdminField label="Add photos" htmlFor="gallery-images">
          <input
            id="gallery-images"
            type="file"
            accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
            multiple
            disabled={isUploading || !gallery || gallery.images.length >= 30}
            onChange={(event) => {
              setSelectedImages(Array.from(event.currentTarget.files ?? []));
              event.currentTarget.value = "";
            }}
            className="mt-2 block w-full min-w-0 rounded-lg border border-slate-300 bg-white p-2 text-sm file:mr-2 file:rounded-md file:border-0 file:bg-violet-100 file:px-2 file:py-1.5 file:text-xs file:font-semibold file:text-violet-800 sm:file:mr-3 sm:file:px-3 sm:file:text-sm"
          />
          </AdminField>
        </div>
        <ImageAttributionFields files={selectedImages} />

        {selectedImages.length > 0 && gallery ? (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-violet-100 bg-violet-50 px-3 py-2 text-sm">
            <span className="text-violet-900">{selectedImages.length} photo(s) selected</span>
            <AdminButton
              type="button"
              onClick={() => void handleUpload()}
              disabled={isUploading || selectedImages.length + gallery.images.length > 30}
            >
              {isUploading ? "Uploading..." : "Upload photos"}
            </AdminButton>
          </div>
        ) : null}
        {selectedImages.length > 0 && gallery && selectedImages.length + gallery.images.length > 30 ? (
          <p role="alert" className="mt-2 text-sm text-red-700">Remove existing photos or choose fewer files. Maximum is 30 photos.</p>
        ) : null}
      </AdminCard>

      {gallery?.images.length ? (
        <div className="grid min-w-0 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {gallery.images.map((image, index) => (
            <article key={`${image.url}-${index}`} className="min-w-0 overflow-hidden rounded-xl border border-violet-200 bg-white">
              <div className="aspect-[4/3] overflow-hidden bg-slate-100">
                <Image
                  src={image.url}
                  alt={`Homepage gallery photo ${index + 1}`}
                  width={800}
                  height={600}
                  unoptimized
                  className="block h-full w-full object-contain"
                />
              </div>
              <div className="flex min-w-0 flex-wrap items-center justify-between gap-2 border-t border-slate-100 px-3 py-2.5">
                <AdminBadge variant="brand">Photo {index + 1}</AdminBadge>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button type="button" onClick={() => void moveImage(index, -1)} disabled={index === 0 || isReordering || removingImage !== null} aria-label={`Move photo ${index + 1} earlier`} className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40">↑</button>
                  <button type="button" onClick={() => void moveImage(index, 1)} disabled={index === gallery.images.length - 1 || isReordering || removingImage !== null} aria-label={`Move photo ${index + 1} later`} className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40">↓</button>
                  <button type="button" onClick={() => void handleRemove(index)} disabled={removingImage !== null || isReordering} className="rounded-lg border border-red-300 px-2.5 py-1.5 text-xs font-semibold text-red-800 hover:bg-red-50 disabled:opacity-40">{removingImage === index ? "Removing..." : "Remove"}</button>
                </div>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <AdminEmptyState title="No homepage photos yet" description="Upload photos to build the homepage gallery." />
      )}
    </AdminShell>
  );
}
