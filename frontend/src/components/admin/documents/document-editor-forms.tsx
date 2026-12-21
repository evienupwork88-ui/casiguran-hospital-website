"use client";

import type { FormEventHandler, RefObject } from "react";
import { ImageAttributionFields } from "@/components/admin/image-attribution-fields";
import type { DocumentItem } from "@/lib/api/documents";

export type DocumentFormState = {
  title: string;
  description: string;
  category: DocumentItem["category"];
  status: "draft" | "published";
};

export function UploadProgress({ percentage }: { percentage: number | null }) {
  return (
    <div className="rounded-lg border border-violet-100 bg-violet-50 px-3 py-2" aria-live="polite">
      <p className="text-sm font-medium text-violet-900">
        {percentage === 100
          ? "Upload sent. Waiting for the server to finish saving..."
          : percentage === null
            ? "Uploading file..."
            : `Uploading file: ${percentage}%`}
      </p>
      <progress
        max={100}
        value={percentage ?? undefined}
        aria-label="File upload progress"
        className="mt-2 h-2 w-full accent-violet-700"
      />
    </div>
  );
}

const IMAGE_EXTENSIONS = ["png", "jpg", "jpeg", "webp", "gif", "svg"];

function getFileKind(extension?: string | null, mimeType?: string | null): "pdf" | "image" | "other" {
  const ext = (extension ?? "").toLowerCase().replace(".", "");
  const mime = (mimeType ?? "").toLowerCase();
  if (ext === "pdf" || mime.includes("pdf")) return "pdf";
  if (IMAGE_EXTENSIONS.includes(ext) || mime.startsWith("image/")) return "image";
  return "other";
}

function FilePreview({
  url,
  name,
  extension,
  mimeType,
}: {
  url?: string | null;
  name: string;
  extension?: string | null;
  mimeType?: string | null;
}) {
  const kind = getFileKind(extension, mimeType);

  if (!url) {
    return (
      <div className="flex h-full items-center justify-center p-6 text-center text-sm text-slate-500">
        No preview available for this file.
      </div>
    );
  }

  if (kind === "pdf") {
    return <iframe key={url} src={url} title={`Preview of ${name}`} className="h-full w-full border-0" />;
  }

  if (kind === "image") {
    return (
      <div className="flex h-full items-center justify-center overflow-auto p-3">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={url} alt={name} className="max-h-full max-w-full object-contain" />
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col items-center justify-center gap-1 p-6 text-center">
      <p className="text-sm font-semibold text-slate-900">Preview not available for this file type</p>
      <p className="text-xs text-slate-500">Word, Excel, and PowerPoint files can&apos;t be previewed in the browser.</p>
    </div>
  );
}

export function CreateDocumentForm({
  form,
  selectedFile,
  fileInputRef,
  isSubmitting,
  error,
  uploadProgress,
  defaultTitle,
  onChange,
  onFileSelect,
  onSubmit,
}: {
  form: DocumentFormState;
  selectedFile: File | null;
  fileInputRef: RefObject<HTMLInputElement | null>;
  isSubmitting: boolean;
  error: string;
  uploadProgress: number | null | undefined;
  defaultTitle: string;
  onChange: (updates: Partial<DocumentFormState>) => void;
  onFileSelect: (file: File | null) => void;
  onSubmit: FormEventHandler<HTMLFormElement>;
}) {
  return (
    <form onSubmit={onSubmit} className="mb-8 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <div className="grid gap-5 md:grid-cols-2">
        <label className="block text-sm font-medium text-slate-700 md:col-span-2">
          Title
          <input
            list="document-title-suggestions"
            maxLength={200}
            value={form.title}
            placeholder={`Optional — defaults to ${defaultTitle}`}
            onChange={(event) => onChange({ title: event.target.value })}
            className="mt-2 w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2.5 text-slate-900 outline-none transition focus:border-violet-500 focus:bg-white"
          />
          <datalist id="document-title-suggestions">
            <option value="Hospital Development Plan" />
          </datalist>
        </label>

        <label className="block text-sm font-medium text-slate-700">
          Category
          <select
            value={form.category}
            onChange={(event) => onChange({ category: event.target.value as DocumentItem["category"] })}
            className="mt-2 w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2.5 text-slate-900 outline-none transition focus:border-violet-500 focus:bg-white"
          >
            <option value="report">Report</option>
            <option value="policy">Policy</option>
            <option value="citizens_charter">Citizen&apos;s Charter</option>
            <option value="org_chart">Org chart</option>
            <option value="development_plan">Hospital Development Plan</option>
            <option value="patient_rights">Patient Rights</option>
            <option value="other">Other</option>
          </select>
        </label>

        <label className="block text-sm font-medium text-slate-700">
          Status
          <select
            value={form.status}
            onChange={(event) => onChange({ status: event.target.value as "draft" | "published" })}
            className="mt-2 w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2.5 text-slate-900 outline-none transition focus:border-violet-500 focus:bg-white"
          >
            <option value="draft">Draft</option>
            <option value="published">Published</option>
          </select>
          <span className="mt-1 block text-xs font-normal text-slate-500">
            Drafts stay in the admin console. Published documents appear on the public website.
          </span>
        </label>

        <label className="block text-sm font-medium text-slate-700 md:col-span-2">
          File
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.png,.jpg,.jpeg,.webp,.svg,application/pdf,image/png,image/jpeg,image/webp,image/svg+xml"
            onChange={(event) => onFileSelect(event.target.files?.[0] ?? null)}
            className="mt-2 block w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2.5 text-sm text-slate-700 file:mr-3 file:rounded-full file:border-0 file:bg-violet-700 file:px-3 file:py-2 file:text-sm file:font-semibold file:text-white"
            required
          />
          <span className="mt-1 block text-xs font-normal text-slate-500">
            {form.category === "org_chart"
              ? "Org chart images, including SVG: maximum 25MB. SVG is sanitized on upload and stays sharp when enlarged. Org chart PDFs and other documents: maximum 15MB."
              : "Images: maximum 5MB. Documents: maximum 15MB. SVG files are available for Org chart and set that category automatically."}
          </span>
        </label>
        <ImageAttributionFields files={selectedFile?.type.startsWith("image/") ? [selectedFile] : []} />

        {uploadProgress !== undefined ? <UploadProgress percentage={uploadProgress} /> : null}

        <label className="block text-sm font-medium text-slate-700 md:col-span-2">
          Description
          <textarea
            maxLength={5000}
            value={form.description}
            onChange={(event) => onChange({ description: event.target.value })}
            className="mt-2 min-h-24 w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2.5 text-slate-900 outline-none transition focus:border-violet-500 focus:bg-white"
          />
        </label>
      </div>

      {error ? (
        <div role="alert" className="mt-5 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </div>
      ) : null}

      <div className="mt-6 flex justify-end">
        <button
          type="submit"
          disabled={isSubmitting}
          className="rounded-xl bg-violet-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-violet-800 disabled:cursor-not-allowed disabled:bg-violet-400"
        >
          {isSubmitting ? "Saving..." : form.status === "published" ? "Publish document" : "Save as draft"}
        </button>
      </div>
    </form>
  );
}

export function EditDocumentForm({
  editingDocument,
  form,
  selectedFile,
  previewUrl,
  currentFileName,
  currentFileUrl,
  fileInputRef,
  isSubmitting,
  error,
  uploadProgress,
  defaultTitle,
  onChange,
  onFileSelect,
  onSubmit,
  onClose,
}: {
  editingDocument: DocumentItem | null;
  form: DocumentFormState;
  selectedFile: File | null;
  previewUrl: string | null;
  currentFileName: string;
  currentFileUrl?: string | null;
  fileInputRef: RefObject<HTMLInputElement | null>;
  isSubmitting: boolean;
  error: string;
  uploadProgress: number | null | undefined;
  defaultTitle: string;
  onChange: (updates: Partial<DocumentFormState>) => void;
  onFileSelect: (file: File | null) => void;
  onSubmit: FormEventHandler<HTMLFormElement>;
  onClose: () => void;
}) {
  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/55 p-4" role="presentation">
      <section role="dialog" aria-modal="true" aria-labelledby="edit-document-title" className="max-h-[90dvh] w-full max-w-3xl overflow-y-auto overscroll-contain rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
        <div className="mb-6 flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-violet-700">Document details</p>
            <h2 id="edit-document-title" className="mt-2 text-2xl font-semibold text-slate-950">Edit document</h2>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-slate-200 text-xl leading-none text-slate-500 hover:bg-slate-50">&times;</button>
        </div>
        <form onSubmit={onSubmit} className="space-y-5">
          <label className="block text-sm font-medium text-slate-700">
            Title
            <input maxLength={200} value={form.title} placeholder={`Optional — defaults to ${defaultTitle}`} onChange={(event) => onChange({ title: event.target.value })} className="mt-2 w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2.5 text-slate-900" />
          </label>
          <div className="grid gap-5 sm:grid-cols-2">
            <label className="block text-sm font-medium text-slate-700">
              Category
              <select value={form.category} onChange={(event) => onChange({ category: event.target.value as DocumentItem["category"] })} className="mt-2 w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2.5 text-slate-900">
                <option value="report">Report</option>
                <option value="policy">Policy</option>
                <option value="citizens_charter">Citizen&apos;s Charter</option>
                <option value="org_chart">Org chart</option>
                <option value="development_plan">Hospital Development Plan</option>
                <option value="patient_rights">Patient Rights</option>
                <option value="other">Other</option>
              </select>
            </label>
            <label className="block text-sm font-medium text-slate-700">
              Publication status
              <select value={form.status} onChange={(event) => onChange({ status: event.target.value as "draft" | "published" })} className="mt-2 w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2.5 text-slate-900">
                <option value="draft">Draft</option>
                <option value="published">Published</option>
              </select>
              <span className="mt-1 block text-xs font-normal text-slate-500">Drafts stay in admin; published documents are public.</span>
            </label>
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700" htmlFor="replacement-document-file">Replace file (optional)</label>
            <p className="mt-1 text-xs text-slate-500">
              Current file: {currentFileName}. Leave this empty to keep it.
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {form.category === "org_chart"
                ? "Org chart images, including SVG: maximum 25MB. SVG is sanitized on upload and stays sharp when enlarged. Org chart PDFs and other documents: maximum 15MB."
                : "Images: maximum 5MB. Documents: maximum 15MB."}
            </p>
            <input
              id="replacement-document-file"
              ref={fileInputRef}
              type="file"
              accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.png,.jpg,.jpeg,.webp,.svg,application/pdf,image/png,image/jpeg,image/webp,image/svg+xml"
              onChange={(event) => onFileSelect(event.target.files?.[0] ?? null)}
              className="mt-2 block w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2.5 text-sm text-slate-700 file:mr-3 file:rounded-full file:border-0 file:bg-violet-700 file:px-3 file:py-2 file:text-sm file:font-semibold file:text-white"
            />
            <ImageAttributionFields files={selectedFile?.type.startsWith("image/") ? [selectedFile] : []} />
            {selectedFile ? <p className="mt-2 text-sm text-violet-700">Replacement selected: {selectedFile.name}</p> : null}
            {uploadProgress !== undefined ? <div className="mt-3"><UploadProgress percentage={uploadProgress} /></div> : null}

            {/* Preview: replacement file kung may napili, kung wala ang kasalukuyang file */}
            <div className="mt-4">
              <div className="mb-2 flex items-center justify-between gap-3">
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">
                  {selectedFile ? "New file preview (not saved yet)" : "Current file preview"}
                </p>
                {(selectedFile ? previewUrl : currentFileUrl) ? (
                  <a
                    href={(selectedFile ? previewUrl : currentFileUrl) ?? undefined}
                    target="_blank"
                    rel="noreferrer"
                    className="text-xs font-semibold text-violet-700 hover:text-violet-900"
                  >
                    Open in new tab
                  </a>
                ) : null}
              </div>
              <div className="h-80 overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
                {selectedFile ? (
                  <FilePreview
                    url={previewUrl}
                    name={selectedFile.name}
                    extension={selectedFile.name.split(".").pop()}
                    mimeType={selectedFile.type}
                  />
                ) : (
                  <FilePreview
                    url={currentFileUrl}
                    name={currentFileName}
                    extension={editingDocument?.fileExtension ?? currentFileName.split(".").pop()}
                    mimeType={editingDocument?.mimeType}
                  />
                )}
              </div>
            </div>
          </div>
          <label className="block text-sm font-medium text-slate-700">
            Description
            <textarea maxLength={5000} value={form.description} onChange={(event) => onChange({ description: event.target.value })} className="mt-2 min-h-28 w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2.5 text-slate-900" />
          </label>
          {error ? <div role="alert" className="border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div> : null}
          <div className="flex justify-end gap-3">
            <button type="button" disabled={isSubmitting} onClick={onClose} className="border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60">Cancel</button>
            <button type="submit" disabled={isSubmitting} className="bg-violet-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-violet-800 disabled:opacity-60">{isSubmitting ? "Saving..." : "Save changes"}</button>
          </div>
        </form>
      </section>
    </div>
  );
}
