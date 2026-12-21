"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { AdminShell } from "@/components/admin/admin-shell";
import { AdminButton, AdminModal } from "@/components/admin/ui";
import { CitizensCharterSlideshowManager } from "@/components/admin/citizens-charter-slideshow-manager";
import { CreateDocumentForm, EditDocumentForm, UploadProgress, type DocumentFormState } from "@/components/admin/documents/document-editor-forms";
import { DocumentsList, DOCUMENT_CATEGORY_LABELS } from "@/components/admin/documents/documents-list";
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

function defaultTitleForCategory(category: DocumentItem["category"]) {
  return DOCUMENT_CATEGORY_LABELS[category] ?? "Document";
}

type UploadTarget = "create" | "edit" | "navigation";

function validateFile(file: File, category: DocumentItem["category"]): string | null {
  const extension = file.name.toLowerCase().split(".").pop();
  const isImage = ["jpg", "jpeg", "png", "webp"].includes(extension ?? "") ||
    (category === "org_chart" && extension === "svg");
  const limit = category === "org_chart" && isImage ? 25 : isImage ? 5 : 15;
  if (file.size > limit * 1024 * 1024) return `File exceeds the ${limit}MB limit for this file type.`;
  return null;
}

export default function AdminDocumentsPage() {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const editFileInputRef = useRef<HTMLInputElement | null>(null);
  const editPreviewUrlRef = useRef<string | null>(null);
  const [items, setItems] = useState<DocumentItem[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [form, setForm] = useState<DocumentFormState>(emptyForm);
  const [editForm, setEditForm] = useState<DocumentFormState>(emptyForm);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [editSelectedFile, setEditSelectedFile] = useState<File | null>(null);
  const [uploadProgress, setUploadProgress] = useState<{ target: UploadTarget; percentage: number | null } | null>(null);
  const [editPreviewUrl, setEditPreviewUrl] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [formError, setFormError] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [isSlideshowOpen, setIsSlideshowOpen] = useState(false);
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
    setIsFormOpen(false);
    setEditFile(null);
    if (editFileInputRef.current) editFileInputRef.current.value = "";
    setIsEditDirty(false);
    setFormError("");
  }, [setEditFile]);

  const requestCloseForm = useCallback(() => {
    if (isSubmitting) return;
    if (editingId) {
      if (isEditDirty && !window.confirm("Discard your unsaved changes?")) return;
      closeEdit();
      return;
    }

    if (fileInputRef.current) fileInputRef.current.value = "";
    setFormError("");
    setIsFormOpen(false);
  }, [isSubmitting, editingId, isEditDirty, closeEdit]);

  async function loadItems() {
    try {
      const data = await getAdminDocuments();
      setItems(data);
      setSelectedIds([]);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Unable to load documents.");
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
    if (!isFormOpen && !pendingNavigation && !isSlideshowOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [isFormOpen, isSlideshowOpen, pendingNavigation]);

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

  // Revoke any leftover blob URL on unmount
  useEffect(() => {
    return () => {
      if (editPreviewUrlRef.current) URL.revokeObjectURL(editPreviewUrlRef.current);
    };
  }, []);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError("");

    if (!selectedFile) {
      setFormError("Please choose a document file.");
      return;
    }

    const fileError = validateFile(selectedFile, form.category);
    if (fileError) {
      setFormError(fileError);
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
      setIsFormOpen(false);
      window.localStorage.removeItem(localDraftKey);
      if (fileInputRef.current) fileInputRef.current.value = "";
      await loadItems();
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unable to save document.";
      setFormError(message);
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
    setIsFormOpen(false);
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

    setFormError("");
    setIsSubmitting(true);

    try {
      await saveEdit();
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unable to update document.";
      setFormError(message);
      showError(message, "Unable to update document");
    } finally {
      setUploadProgress(null);
      setIsSubmitting(false);
    }
  }

  function beginEdit(item: DocumentItem) {
    setEditingId(item.id);
    setIsFormOpen(true);
    setEditForm({ title: item.title, description: item.description ?? "", category: item.category, status: item.status });
    setEditFile(null);
    if (editFileInputRef.current) editFileInputRef.current.value = "";
    setIsEditDirty(false);
    setFormError("");
  }

  function beginCreate() {
    if (!isCreateDirty && !restoredDraft) {
      setForm(emptyForm);
      setSelectedFile(null);
    }
    setEditingId(null);
    setFormError("");
    setIsFormOpen(true);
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
      {loadError ? <div role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{loadError}</div> : null}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
        <p className="max-w-3xl text-sm leading-6 text-slate-600">Manage public documents, reports, policies, and key hospital resources.</p>
        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto sm:justify-end">
          <Link href="/admin/documents/hospital-history" className="px-2 py-2 text-sm font-semibold text-violet-800 hover:text-violet-900">
            Manage hospital history
          </Link>
          <AdminButton type="button" variant="secondary" onClick={() => setIsSlideshowOpen(true)} className="whitespace-nowrap">
            Header photos
          </AdminButton>
          <AdminButton type="button" onClick={beginCreate} className="whitespace-nowrap">
            {restoredDraft || isCreateDirty ? "Continue draft" : "Add document"}
          </AdminButton>
        </div>
      </div>

      <details className="mb-4 rounded-xl border border-violet-200 bg-white">
        <summary className="cursor-pointer px-4 py-3 text-sm font-semibold text-violet-800">Import from Excel</summary>
        <div className="border-t border-violet-100 px-4 py-3">
          <CmsSpreadsheetImport resource="documents" onImported={loadItems} />
        </div>
      </details>

      <div className="mb-3 flex justify-end">
        <CmsBulkDeleteButton resource="documents" ids={selectedIds} itemLabel="document" onDeleted={async () => {
          if (editingId && selectedIds.includes(editingId)) {
            closeEdit();
            setEditForm(emptyForm);
          }
          await loadItems();
        }} />
      </div>
      <DocumentsList
        items={items}
        isLoading={isLoading}
        selectedIds={selectedIds}
        onSelectAll={(checked) => setSelectedIds(checked ? items.map((item) => item.id) : [])}
        onToggleSelection={(id, checked) => setSelectedIds((current) => checked ? [...current, id] : current.filter((selectedId) => selectedId !== id))}
        onEdit={beginEdit}
        onDelete={handleDelete}
        onAdd={beginCreate}
        addLabel={restoredDraft || isCreateDirty ? "Continue draft" : "Add document"}
      />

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

      <AdminModal
        open={isSlideshowOpen}
        size="lg"
        closeOnOutsideClick={false}
        title="Header photos"
        onClose={() => setIsSlideshowOpen(false)}
      >
        <CitizensCharterSlideshowManager />
      </AdminModal>

      <AdminModal
        open={isFormOpen && !pendingNavigation}
        size="lg"
        closeOnOutsideClick={false}
        title={editingId ? "Edit document" : "Add document"}
        onClose={requestCloseForm}
      >
        {!editingId && restoredDraft ? (
          <div role="status" className="mb-5 border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
            Your unfinished form was restored. Please select its file again; browsers do not retain file selections.
          </div>
        ) : null}
        {editingId ? (
          <EditDocumentForm
            editingDocument={editingDocument}
            form={editForm}
            selectedFile={editSelectedFile}
            previewUrl={editPreviewUrl}
            currentFileName={currentFileName}
            currentFileUrl={currentFileUrl}
            fileInputRef={editFileInputRef}
            isSubmitting={isSubmitting}
            error={formError}
            uploadProgress={uploadProgress?.target === "edit" ? uploadProgress.percentage : undefined}
            defaultTitle={defaultTitleForCategory(editForm.category)}
            onChange={(updates) => {
              setEditForm((current) => ({ ...current, ...updates }));
              setIsEditDirty(true);
            }}
            onFileSelect={(file) => {
              setEditFile(file);
              if (file?.name.toLowerCase().endsWith(".svg")) {
                setEditForm((current) => ({ ...current, category: "org_chart" }));
              }
              setIsEditDirty(true);
            }}
            onSubmit={handleEditSubmit}
            onClose={requestCloseForm}
          />
        ) : (
          <CreateDocumentForm
            form={form}
            selectedFile={selectedFile}
            fileInputRef={fileInputRef}
            isSubmitting={isSubmitting}
            error={formError}
            uploadProgress={uploadProgress?.target === "create" ? uploadProgress.percentage : undefined}
            defaultTitle={defaultTitleForCategory(form.category)}
            onChange={(updates) => {
              setForm((current) => ({ ...current, ...updates }));
              setIsCreateDirty(true);
            }}
            onFileSelect={(file) => {
              setSelectedFile(file);
              if (file?.name.toLowerCase().endsWith(".svg")) {
                setForm((current) => ({ ...current, category: "org_chart" }));
              }
              setIsCreateDirty(true);
              setRestoredDraft(false);
            }}
            onSubmit={handleSubmit}
          />
        )}
      </AdminModal>

      <AdminModal
        open={Boolean(pendingNavigation)}
        size="md"
        closeOnOutsideClick={false}
        title="Save before leaving?"
        onClose={() => {
          if (!isSubmitting) setPendingNavigation(null);
        }}
      >
        <p className="text-sm font-semibold text-violet-700">Unsaved changes</p>
        <p className="mt-3 text-sm leading-6 text-slate-600">{leaveMessage}</p>
        {uploadProgress?.target === "navigation" ? <div className="mt-4"><UploadProgress percentage={uploadProgress.percentage} /></div> : null}
        {navigationError ? <div role="alert" className="mt-4 border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{navigationError}</div> : null}
        <div className="mt-6 flex flex-wrap justify-end gap-2">
          <button type="button" disabled={isSubmitting} onClick={() => setPendingNavigation(null)} className="border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50">Stay</button>
          <button type="button" disabled={isSubmitting} onClick={discardAndNavigate} className="border border-red-200 px-3 py-2 text-sm font-semibold text-red-700 hover:bg-red-50">Discard</button>
          <button type="button" disabled={isSubmitting} onClick={saveDraftAndNavigate} className="bg-violet-700 px-3 py-2 text-sm font-semibold text-white hover:bg-violet-800 disabled:opacity-60">{isSubmitting ? "Saving..." : isEditDirty && editingId ? "Save changes & leave" : "Save draft & leave"}</button>
          </div>
      </AdminModal>
    </AdminShell>
  );
}