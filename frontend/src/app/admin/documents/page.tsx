"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { AdminShell } from "@/components/admin/admin-shell";
import { ImageAttributionFields } from "@/components/admin/image-attribution-fields";
import { CitizensCharterSlideshowManager } from "@/components/admin/citizens-charter-slideshow-manager";
import { deleteDocument, getAdminDocuments, type DocumentItem, updateDocument, uploadDocument } from "@/lib/api/documents";
import { useNotifications } from "@/components/providers/notification-provider";
import { appendImageAttributions } from "@/lib/image-attribution";
import { CmsBulkDeleteButton, CmsSpreadsheetImport } from "@/components/admin/cms-bulk-tools";

const emptyForm = {
  title: "",
  description: "",
  category: "other" as DocumentItem["category"],
  status: "draft" as "draft" | "published",
};

const localDraftKey = "cdh-admin-documents-draft";

const CATEGORY_LABELS: Record<string, string> = {
  report: "Report",
  policy: "Policy",
  citizens_charter: "Citizen's Charter",
  org_chart: "Org Chart",
  development_plan: "Hospital Development Plan",
  patient_rights: "Patient Rights",
  other: "Other",
};

function defaultTitleForCategory(category: DocumentItem["category"]) {
  return CATEGORY_LABELS[category] ?? "Document";
}

const IMAGE_EXTENSIONS = ["png", "jpg", "jpeg", "webp", "gif", "svg"];

type UploadTarget = "create" | "edit" | "navigation";

function UploadProgress({ percentage }: { percentage: number | null }) {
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

function validateFile(file: File, category: DocumentItem["category"]): string | null {
  const extension = file.name.toLowerCase().split(".").pop();
  const isImage = ["jpg", "jpeg", "png", "webp"].includes(extension ?? "") ||
    (category === "org_chart" && extension === "svg");
  const limit = category === "org_chart" && isImage ? 25 : isImage ? 5 : 15;
  if (file.size > limit * 1024 * 1024) return `File exceeds the ${limit}MB limit for this file type.`;
  return null;
}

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

export default function AdminDocumentsPage() {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const editFileInputRef = useRef<HTMLInputElement | null>(null);
  const editPreviewUrlRef = useRef<string | null>(null);
  const [items, setItems] = useState<DocumentItem[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [form, setForm] = useState(emptyForm);
  const [editForm, setEditForm] = useState(emptyForm);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [editSelectedFile, setEditSelectedFile] = useState<File | null>(null);
  const [uploadProgress, setUploadProgress] = useState<{ target: UploadTarget; percentage: number | null } | null>(null);
  const [editPreviewUrl, setEditPreviewUrl] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [isCreateDirty, setIsCreateDirty] = useState(false);
  const [isEditDirty, setIsEditDirty] = useState(false);
  const [restoredDraft, setRestoredDraft] = useState(false);
  const [pendingNavigation, setPendingNavigation] = useState<string | null>(null);
  const [navigationError, setNavigationError] = useState("");
  const { showSuccess, showError } = useNotifications();

  async function uploadWithProgress(formData: FormData, target: UploadTarget) {
    return uploadDocument(formData, (percentage) => setUploadProgress({ target, percentage }));
  }

  const hasUnsavedChanges = isCreateDirty || isEditDirty;
  const hasUnsavedChangesRef = useRef(hasUnsavedChanges);

  useEffect(() => {
    hasUnsavedChangesRef.current = hasUnsavedChanges;
  }, [hasUnsavedChanges]);

  // Sets the replacement file and manages its blob preview URL (revokes the old one).
  const setEditFile = useCallback((file: File | null) => {
    if (editPreviewUrlRef.current) URL.revokeObjectURL(editPreviewUrlRef.current);
    const url = file ? URL.createObjectURL(file) : null;
    editPreviewUrlRef.current = url;
    setEditPreviewUrl(url);
    setEditSelectedFile(file);
  }, []);

  const closeEdit = useCallback(() => {
    setEditingId(null);
    setEditFile(null);
    if (editFileInputRef.current) editFileInputRef.current.value = "";
    setIsEditDirty(false);
    setError("");
  }, [setEditFile]);

  // Close/Cancel/Escape: magtanong muna kapag may unsaved na binago sa edit modal
  const requestCloseEdit = useCallback(() => {
    if (isEditDirty && !window.confirm("Discard your unsaved changes?")) return;
    closeEdit();
  }, [isEditDirty, closeEdit]);

  async function loadItems() {
    try {
      const data = await getAdminDocuments();
      setItems(data);
      setSelectedIds([]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load documents.");
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => {
    const timeout = window.setTimeout(() => void loadItems(), 0);
    return () => window.clearTimeout(timeout);
  }, []);

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      const savedDraft = window.localStorage.getItem(localDraftKey);
      if (!savedDraft) return;

      try {
        setForm({ ...emptyForm, ...JSON.parse(savedDraft) });
        setRestoredDraft(true);
      } catch {
        window.localStorage.removeItem(localDraftKey);
      }
    }, 0);
    return () => window.clearTimeout(timeout);
  }, []);

  useEffect(() => {
    if (!isCreateDirty) return;
    window.localStorage.setItem(localDraftKey, JSON.stringify(form));
  }, [form, isCreateDirty]);

  useEffect(() => {
    if (!hasUnsavedChanges) return;

    function warnBeforeUnload(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = "";
    }

    window.addEventListener("beforeunload", warnBeforeUnload);
    return () => window.removeEventListener("beforeunload", warnBeforeUnload);
  }, [hasUnsavedChanges]);

  useEffect(() => {
    const browserNavigation = (window as Window & { navigation?: EventTarget }).navigation;
    if (!browserNavigation) return;

    const handleNavigate: EventListener = (event) => {
      const navigationEvent = event as Event & {
        canIntercept?: boolean;
        navigationType?: string;
        destination?: { url?: string };
      };
      if (!navigationEvent.canIntercept || !hasUnsavedChangesRef.current || !navigationEvent.destination?.url) return;

      const destination = new URL(navigationEvent.destination.url);
      if (destination.origin !== window.location.origin) return;

      event.preventDefault();
      setNavigationError("");
      setPendingNavigation(`${destination.pathname}${destination.search}${destination.hash}`);
    };

    browserNavigation.addEventListener("navigate", handleNavigate);
    return () => browserNavigation.removeEventListener("navigate", handleNavigate);
  }, []);

  // Escape closes the top-most dialog
  useEffect(() => {
    if (!editingId && !pendingNavigation) return;

    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape" || isSubmitting) return;
      if (pendingNavigation) setPendingNavigation(null);
      else requestCloseEdit();
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [editingId, pendingNavigation, isSubmitting, requestCloseEdit]);

  // Revoke any leftover blob URL on unmount
  useEffect(() => {
    return () => {
      if (editPreviewUrlRef.current) URL.revokeObjectURL(editPreviewUrlRef.current);
    };
  }, []);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    if (!selectedFile) {
      setError("Please choose a document file.");
      return;
    }

    const fileError = validateFile(selectedFile, form.category);
    if (fileError) {
      setError(fileError);
      return;
    }

    setIsSubmitting(true);

    try {
      const formData = new FormData();
      formData.append("title", form.title.trim() || defaultTitleForCategory(form.category));
      formData.append("description", form.description);
      formData.append("category", form.category);
      formData.append("status", form.status);
      formData.append("file", selectedFile);
      if (selectedFile.type.startsWith("image/")) appendImageAttributions(formData, [selectedFile]);
      await uploadWithProgress(formData, "create");
      showSuccess(form.status === "published" ? "Document published." : "Document saved as a draft.", "Saved");
      setForm(emptyForm);
      setSelectedFile(null);
      setIsCreateDirty(false);
      setRestoredDraft(false);
      window.localStorage.removeItem(localDraftKey);
      if (fileInputRef.current) fileInputRef.current.value = "";
      await loadItems();
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unable to save document.";
      setError(message);
      showError(message, "Unable to save document");
    } finally {
      setUploadProgress(null);
      setIsSubmitting(false);
    }
  }

  // Shared by "Save changes" and "Save changes & leave". Throws on failure.
  async function saveEdit(target: UploadTarget = "edit") {
    if (!editingId) return;

    const payload = {
      ...editForm,
      title: editForm.title.trim() || defaultTitleForCategory(editForm.category),
    };

    if (editSelectedFile) {
      const fileError = validateFile(editSelectedFile, editForm.category);
      if (fileError) throw new Error(fileError);

      const formData = new FormData();
      formData.append("title", payload.title);
      formData.append("description", payload.description);
      formData.append("category", payload.category);
      formData.append("status", payload.status);
      formData.append("file", editSelectedFile);
      if (editSelectedFile.type.startsWith("image/")) appendImageAttributions(formData, [editSelectedFile]);
      const replacement = await uploadWithProgress(formData, target);

      try {
        await deleteDocument(editingId);
      } catch (deleteError) {
        await deleteDocument(replacement.id).catch(() => undefined);
        throw deleteError;
      }
      showSuccess("Document and file replaced.", "Saved");
    } else {
      await updateDocument(editingId, payload);
      showSuccess("Document updated.", "Saved");
    }

    setEditingId(null);
    setEditFile(null);
    if (editFileInputRef.current) editFileInputRef.current.value = "";
    setIsEditDirty(false);
    await loadItems();
  }

  async function handleEditSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editingId) return;

    const confirmMessage = editSelectedFile
      ? `Replace the current file with "${editSelectedFile.name}"? The old file will be permanently deleted.`
      : "Save your changes to this document?";
    const publicNote =
      editForm.status === "published"
        ? "\n\nThis document is published, so the changes will be visible on the public website."
        : "";
    if (!window.confirm(confirmMessage + publicNote)) return;

    setError("");
    setIsSubmitting(true);

    try {
      await saveEdit();
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unable to update document.";
      setError(message);
      showError(message, "Unable to update document");
    } finally {
      setUploadProgress(null);
      setIsSubmitting(false);
    }
  }

  function beginEdit(item: DocumentItem) {
    setEditingId(item.id);
    setEditForm({ title: item.title, description: item.description ?? "", category: item.category, status: item.status });
    setEditFile(null);
    if (editFileInputRef.current) editFileInputRef.current.value = "";
    setIsEditDirty(false);
    setError("");
  }

  function requestNavigation(href: string) {
    if (!hasUnsavedChangesRef.current) return false;
    setNavigationError("");
    setPendingNavigation(href);
    return true;
  }

  async function saveDraftAndNavigate() {
    if (!pendingNavigation) return;
    setNavigationError("");
    setIsSubmitting(true);

    try {
      if (isEditDirty && editingId) {
        await saveEdit("navigation");
      }

      if (isCreateDirty) {
        if (selectedFile) {
          const fileError = validateFile(selectedFile, form.category);
          if (fileError) throw new Error(fileError);

          const formData = new FormData();
          formData.append("title", form.title.trim() || defaultTitleForCategory(form.category));
          formData.append("description", form.description);
          formData.append("category", form.category);
          formData.append("status", "draft");
          formData.append("file", selectedFile);
          if (selectedFile.type.startsWith("image/")) appendImageAttributions(formData, [selectedFile]);
          await uploadWithProgress(formData, "navigation");
          window.localStorage.removeItem(localDraftKey);
        } else {
          const draftForm = { ...form, status: "draft" as const };
          window.localStorage.setItem(localDraftKey, JSON.stringify(draftForm));
        }
      }

      const destination = pendingNavigation;
      // Update the ref right away so the navigate listener doesn't intercept our own push
      hasUnsavedChangesRef.current = false;
      setIsCreateDirty(false);
      setIsEditDirty(false);
      setPendingNavigation(null);
      router.push(destination);
    } catch (err) {
      setNavigationError(err instanceof Error ? err.message : "Unable to save your changes.");
    } finally {
      setUploadProgress(null);
      setIsSubmitting(false);
    }
  }

  function discardAndNavigate() {
    if (!pendingNavigation) return;
    const destination = pendingNavigation;
    if (isCreateDirty) window.localStorage.removeItem(localDraftKey);
    hasUnsavedChangesRef.current = false;
    setIsCreateDirty(false);
    setIsEditDirty(false);
    setPendingNavigation(null);
    router.push(destination);
  }

  const editingDocument = items.find((item) => item.id === editingId) ?? null;
  const currentFileName = editingDocument?.filePath.split("/").pop() ?? "Stored document";
  const currentFileUrl = editingDocument ? (editingDocument.viewUrl ?? editingDocument.downloadUrl) : undefined;

  const leaveMessage = [
    isEditDirty && editingId ? "Your document edits will be saved." : null,
    isCreateDirty
      ? selectedFile
        ? "Your new document and file will be saved as a draft in Documents."
        : "Your new-document form fields will be saved in this browser. You will need to select the file again when you return."
      : null,
  ]
    .filter(Boolean)
    .join(" ");

  async function handleDelete(item: DocumentItem) {
    if (!window.confirm(`Delete "${item.title}" and its stored file?`)) return;
    try {
      await deleteDocument(item.id);
      if (editingId === item.id) {
        closeEdit();
        setEditForm(emptyForm);
      }
      showSuccess("Document deleted.", "Deleted");
      await loadItems();
    } catch (err) {
      showError(err instanceof Error ? err.message : "Unable to delete document.", "Delete failed");
    }
  }

  return (
    <AdminShell title="Documents" onNavigationAttempt={requestNavigation}>
      <div className="mb-6 flex items-center justify-between">
        <p className="text-slate-600">
          Manage public documents, reports, policies, the Citizen&apos;s Charter, the organizational chart, Patient Rights, and the Hospital Development Plan.
        </p>
      </div>

      <section className="mb-8 flex flex-col gap-4 rounded-2xl border border-violet-200 bg-violet-50/70 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Hospital History</h2>
          <p className="mt-1 text-sm text-slate-600">Edit the hospital history story and upload its background photo.</p>
        </div>
        <Link href="/admin/documents/hospital-history" className="inline-flex shrink-0 justify-center rounded-xl bg-violet-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-violet-800">
          Manage Hospital History
        </Link>
      </section>

      <CitizensCharterSlideshowManager />

      {restoredDraft ? (
        <div role="status" className="mb-5 border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          Your unfinished form was restored. Please select its file again; browsers do not retain file selections.
        </div>
      ) : null}

      <form onSubmit={handleSubmit} className="mb-8 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="grid gap-5 md:grid-cols-2">
          <label className="block text-sm font-medium text-slate-700 md:col-span-2">
            Title
            <input
              list="document-title-suggestions"
              maxLength={200}
              value={form.title}
              placeholder={`Optional — defaults to ${defaultTitleForCategory(form.category)}`}
              onChange={(event) => {
                setForm((current) => ({ ...current, title: event.target.value }));
                setIsCreateDirty(true);
              }}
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
              onChange={(event) => {
                setForm((current) => ({ ...current, category: event.target.value as DocumentItem["category"] }));
                setIsCreateDirty(true);
              }}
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
              onChange={(event) => {
                setForm((current) => ({ ...current, status: event.target.value as "draft" | "published" }));
                setIsCreateDirty(true);
              }}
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
              onChange={(event) => {
                const file = event.target.files?.[0] ?? null;
                setSelectedFile(file);
                if (file?.name.toLowerCase().endsWith(".svg")) {
                  setForm((current) => ({ ...current, category: "org_chart" }));
                }
                setIsCreateDirty(true);
                setRestoredDraft(false);
              }}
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

          {uploadProgress?.target === "create" ? <UploadProgress percentage={uploadProgress.percentage} /> : null}

          <label className="block text-sm font-medium text-slate-700 md:col-span-2">
            Description
            <textarea
              maxLength={5000}
              value={form.description}
              onChange={(event) => {
                setForm((current) => ({ ...current, description: event.target.value }));
                setIsCreateDirty(true);
              }}
              className="mt-2 min-h-24 w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2.5 text-slate-900 outline-none transition focus:border-violet-500 focus:bg-white"
            />
          </label>
        </div>

        {error && !editingId ? (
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

      <CmsSpreadsheetImport resource="documents" onImported={loadItems} />
      <div className="mb-3 flex items-center justify-between">
        <label className="flex items-center gap-2 text-sm text-slate-600">
          <input type="checkbox" checked={items.length > 0 && selectedIds.length === items.length} onChange={(event) => setSelectedIds(event.target.checked ? items.map((item) => item.id) : [])} />
          Select all documents
        </label>
        <CmsBulkDeleteButton resource="documents" ids={selectedIds} itemLabel="document" onDeleted={async () => {
          if (editingId && selectedIds.includes(editingId)) {
            closeEdit();
            setEditForm(emptyForm);
          }
          await loadItems();
        }} />
      </div>
      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
        <table className="min-w-[720px] divide-y divide-slate-200">
          <thead className="bg-slate-50">
            <tr>
              <th className="w-10 px-4 py-3"><input type="checkbox" aria-label="Select all documents" checked={items.length > 0 && selectedIds.length === items.length} onChange={(event) => setSelectedIds(event.target.checked ? items.map((item) => item.id) : [])} /></th>
              <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">Title</th>
              <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">Category</th>
              <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">Status</th>
              <th className="px-5 py-3 text-right text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {isLoading ? (
              <tr>
                <td colSpan={5} className="px-5 py-8 text-center text-sm text-slate-500">Loading documents...</td>
              </tr>
            ) : items.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-5 py-8 text-center text-sm text-slate-500">No documents yet.</td>
              </tr>
            ) : (
              items.map((item) => (
                <tr key={item.id} className="hover:bg-slate-50">
                  <td className="px-4 py-4"><input type="checkbox" aria-label={`Select document ${item.title}`} checked={selectedIds.includes(item.id)} onChange={(event) => setSelectedIds((current) => event.target.checked ? [...current, item.id] : current.filter((id) => id !== item.id))} /></td>
                  <td className="px-5 py-4 text-sm font-medium text-slate-900">
                    <span>{item.title}</span>
                    <code className="mt-1 block max-w-xs break-all text-xs font-normal text-slate-500">{item.filePath}</code>
                  </td>
                  <td className="px-5 py-4 text-sm text-slate-700">{CATEGORY_LABELS[item.category] ?? item.category}</td>
                  <td className="px-5 py-4 text-sm text-slate-700">
                    <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">
                      {item.status}
                    </span>
                  </td>
                  <td className="px-5 py-4 text-right text-sm">
                    <button type="button" onClick={() => beginEdit(item)} className="font-semibold text-violet-700 hover:text-violet-900">Edit</button>
                    <button type="button" onClick={() => handleDelete(item)} className="ml-4 font-semibold text-red-700 hover:text-red-900">Delete</button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <div className="mt-6">
        <Link
          href="/admin/content"
          onClick={(event) => {
            if (requestNavigation("/admin/content")) event.preventDefault();
          }}
          className="text-sm font-medium text-violet-700 hover:text-violet-800"
        >
          ← Back to content overview
        </Link>
      </div>

      {editingId ? (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/55 p-4" role="presentation">
          <section role="dialog" aria-modal="true" aria-labelledby="edit-document-title" className="max-h-[90dvh] w-full max-w-3xl overflow-y-auto overscroll-contain rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
            <div className="mb-6 flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-violet-700">Document details</p>
                <h2 id="edit-document-title" className="mt-2 text-2xl font-semibold text-slate-950">Edit document</h2>
              </div>
              <button type="button" onClick={requestCloseEdit} aria-label="Close" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-slate-200 text-xl leading-none text-slate-500 hover:bg-slate-50">&times;</button>
            </div>
            <form onSubmit={handleEditSubmit} className="space-y-5">
              <label className="block text-sm font-medium text-slate-700">
                Title
                <input maxLength={200} value={editForm.title} placeholder={`Optional — defaults to ${defaultTitleForCategory(editForm.category)}`} onChange={(event) => {
                  setEditForm((current) => ({ ...current, title: event.target.value }));
                  setIsEditDirty(true);
                }} className="mt-2 w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2.5 text-slate-900" />
              </label>
              <div className="grid gap-5 sm:grid-cols-2">
                <label className="block text-sm font-medium text-slate-700">
                  Category
                  <select value={editForm.category} onChange={(event) => {
                    setEditForm((current) => ({ ...current, category: event.target.value as DocumentItem["category"] }));
                    setIsEditDirty(true);
                  }} className="mt-2 w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2.5 text-slate-900">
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
                  <select value={editForm.status} onChange={(event) => {
                    setEditForm((current) => ({ ...current, status: event.target.value as "draft" | "published" }));
                    setIsEditDirty(true);
                  }} className="mt-2 w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2.5 text-slate-900">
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
                  {editForm.category === "org_chart"
                    ? "Org chart images, including SVG: maximum 25MB. SVG is sanitized on upload and stays sharp when enlarged. Org chart PDFs and other documents: maximum 15MB."
                    : "Images: maximum 5MB. Documents: maximum 15MB."}
                </p>
                <input
                  id="replacement-document-file"
                  ref={editFileInputRef}
                  type="file"
                  accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.png,.jpg,.jpeg,.webp,.svg,application/pdf,image/png,image/jpeg,image/webp,image/svg+xml"
                  onChange={(event) => {
                    const file = event.target.files?.[0] ?? null;
                    setEditFile(file);
                    if (file?.name.toLowerCase().endsWith(".svg")) {
                      setEditForm((current) => ({ ...current, category: "org_chart" }));
                    }
                    setIsEditDirty(true);
                  }}
                  className="mt-2 block w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2.5 text-sm text-slate-700 file:mr-3 file:rounded-full file:border-0 file:bg-violet-700 file:px-3 file:py-2 file:text-sm file:font-semibold file:text-white"
                />
                <ImageAttributionFields files={editSelectedFile?.type.startsWith("image/") ? [editSelectedFile] : []} />
                {editSelectedFile ? <p className="mt-2 text-sm text-violet-700">Replacement selected: {editSelectedFile.name}</p> : null}
                {uploadProgress?.target === "edit" ? <div className="mt-3"><UploadProgress percentage={uploadProgress.percentage} /></div> : null}

                {/* Preview: replacement file kung may napili, kung wala ang kasalukuyang file */}
                <div className="mt-4">
                  <div className="mb-2 flex items-center justify-between gap-3">
                    <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">
                      {editSelectedFile ? "New file preview (not saved yet)" : "Current file preview"}
                    </p>
                    {(editSelectedFile ? editPreviewUrl : currentFileUrl) ? (
                      <a
                        href={(editSelectedFile ? editPreviewUrl : currentFileUrl) ?? undefined}
                        target="_blank"
                        rel="noreferrer"
                        className="text-xs font-semibold text-violet-700 hover:text-violet-900"
                      >
                        Open in new tab
                      </a>
                    ) : null}
                  </div>
                  <div className="h-80 overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
                    {editSelectedFile ? (
                      <FilePreview
                        url={editPreviewUrl}
                        name={editSelectedFile.name}
                        extension={editSelectedFile.name.split(".").pop()}
                        mimeType={editSelectedFile.type}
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
                <textarea maxLength={5000} value={editForm.description} onChange={(event) => {
                  setEditForm((current) => ({ ...current, description: event.target.value }));
                  setIsEditDirty(true);
                }} className="mt-2 min-h-28 w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2.5 text-slate-900" />
              </label>
              {error ? <div role="alert" className="border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div> : null}
              <div className="flex justify-end gap-3">
                <button type="button" disabled={isSubmitting} onClick={requestCloseEdit} className="border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60">Cancel</button>
                <button type="submit" disabled={isSubmitting} className="bg-violet-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-violet-800 disabled:opacity-60">{isSubmitting ? "Saving..." : "Save changes"}</button>
              </div>
            </form>
          </section>
        </div>
      ) : null}

      {pendingNavigation ? (
        <div className="fixed inset-0 z-[110] flex items-center justify-center bg-slate-950/55 p-4" role="presentation">
          <section role="dialog" aria-modal="true" aria-labelledby="save-draft-title" className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-violet-700">Unsaved changes</p>
            <h2 id="save-draft-title" className="mt-2 text-xl font-semibold text-slate-950">Save before leaving?</h2>
            <p className="mt-3 text-sm leading-6 text-slate-600">{leaveMessage}</p>
            {uploadProgress?.target === "navigation" ? <div className="mt-4"><UploadProgress percentage={uploadProgress.percentage} /></div> : null}
            {navigationError ? <div role="alert" className="mt-4 border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{navigationError}</div> : null}
            <div className="mt-6 flex flex-wrap justify-end gap-2">
              <button type="button" disabled={isSubmitting} onClick={() => setPendingNavigation(null)} className="border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50">Stay</button>
              <button type="button" disabled={isSubmitting} onClick={discardAndNavigate} className="border border-red-200 px-3 py-2 text-sm font-semibold text-red-700 hover:bg-red-50">Discard</button>
              <button type="button" disabled={isSubmitting} onClick={saveDraftAndNavigate} className="bg-violet-700 px-3 py-2 text-sm font-semibold text-white hover:bg-violet-800 disabled:opacity-60">{isSubmitting ? "Saving..." : isEditDirty && editingId ? "Save changes & leave" : "Save draft & leave"}</button>
            </div>
          </section>
        </div>
      ) : null}
    </AdminShell>
  );
}