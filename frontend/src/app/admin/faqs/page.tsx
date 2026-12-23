"use client";

import { useCallback, useEffect, useState } from "react";
import { AdminShell } from "@/components/admin/admin-shell";
import { AdminBadge, AdminButton, AdminCard, AdminEmptyState, AdminModal } from "@/components/admin/ui";
import { useNotifications } from "@/components/providers/notification-provider";
import { archiveFaq, FAQ_CATEGORIES, getAdminFaqs, saveFaq, type FaqCategory, type FaqItem } from "@/lib/api/faqs";
import { containsProfanity } from "@/lib/profanity-filter";
import { CmsBulkDeleteButton, CmsSpreadsheetImport } from "@/components/admin/cms-bulk-tools";

type FaqForm = { question: string; answer: string; category: FaqCategory; displayOrder: number; isActive: boolean };
const emptyForm: FaqForm = { question: "", answer: "", category: "General", displayOrder: 0, isActive: true };

export default function AdminFaqsPage() {
  const [items, setItems] = useState<FaqItem[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [form, setForm] = useState<FaqForm>(emptyForm);
  const [editing, setEditing] = useState<FaqItem | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");
  const { showSuccess, showError } = useNotifications();

  const loadFaqs = useCallback(async () => {
    try {
      setItems(await getAdminFaqs());
      setSelectedIds([]);
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load FAQs.");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => { void loadFaqs(); }, [loadFaqs]);

  useEffect(() => {
    if (!isModalOpen) return;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = ""; };
  }, [isModalOpen]);

  function resetForm() {
    setEditing(null);
    setForm(emptyForm);
    setIsModalOpen(false);
    setError("");
  }

  function openCreate() {
    resetForm();
    setForm({ ...emptyForm, displayOrder: items.length });
    setIsModalOpen(true);
  }

  function openEdit(item: FaqItem) {
    setEditing(item);
    setForm({ question: item.question, answer: item.answer, category: item.category, displayOrder: item.displayOrder, isActive: item.isActive });
    setError("");
    setIsModalOpen(true);
  }

  async function handleSave(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (containsProfanity(form.question) || containsProfanity(form.answer)) {
      setError("Please use respectful language.");
      return;
    }
    setIsSaving(true);
    setError("");
    try {
      await saveFaq(form, editing?.id);
      showSuccess(editing ? "FAQ updated." : "FAQ created.", "Saved");
      resetForm();
      await loadFaqs();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to save FAQ.");
    } finally {
      setIsSaving(false);
    }
  }

  async function handleArchive(item: FaqItem) {
    try {
      await archiveFaq(item.id);
      showSuccess("FAQ archived from the public website.", "Archived");
      await loadFaqs();
    } catch (err) {
      showError(err instanceof Error ? err.message : "Unable to archive FAQ.", "Archive failed");
    }
  }

  async function toggleActive(item: FaqItem) {
    try {
      await saveFaq({ isActive: !item.isActive }, item.id);
      await loadFaqs();
    } catch (err) {
      showError(err instanceof Error ? err.message : "Unable to update FAQ status.", "Update failed");
    }
  }

  async function moveItem(item: FaqItem, direction: -1 | 1) {
    const ordered = [...items].sort((a, b) => a.displayOrder - b.displayOrder);
    const index = ordered.findIndex((faq) => faq.id === item.id);
    const neighborIndex = index + direction;
    if (neighborIndex < 0 || neighborIndex >= ordered.length) return;
    [ordered[index], ordered[neighborIndex]] = [ordered[neighborIndex], ordered[index]];
    try {
      await Promise.all(ordered.map((faq, displayOrder) => saveFaq({ displayOrder }, faq.id)));
      await loadFaqs();
    } catch (err) {
      showError(err instanceof Error ? err.message : "Unable to reorder FAQs.", "Reorder failed");
      await loadFaqs();
    }
  }

  return (
    <AdminShell title="FAQs">
      <div className="mb-5 flex items-center justify-between gap-4">
        <p className="max-w-3xl text-sm leading-6 text-slate-600">Manage the published answers shown below the public contact form. Answers are informational; do not publish personal medical advice.</p>
        <AdminButton type="button" onClick={openCreate} className="whitespace-nowrap">Add FAQ</AdminButton>
      </div>

      <CmsSpreadsheetImport resource="faqs" onImported={loadFaqs} />
      {error && !isModalOpen ? <div role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{error}</div> : null}
      <div className="mb-3 flex items-center justify-between gap-3">
        <label className="flex items-center gap-2 text-sm text-slate-600">
          <input type="checkbox" checked={items.length > 0 && selectedIds.length === items.length} onChange={(event) => setSelectedIds(event.target.checked ? items.map((item) => item.id) : [])} />
          Select all FAQs
        </label>
        <CmsBulkDeleteButton resource="faqs" ids={selectedIds} itemLabel="FAQ" onDeleted={async () => {
          if (editing && selectedIds.includes(editing.id)) resetForm();
          await loadFaqs();
        }} />
      </div>

      <div className="hidden xl:block">
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
          <table className="w-full table-fixed text-left text-sm">
            <colgroup><col style={{ width: "40px" }} /><col style={{ width: "58px" }} /><col style={{ width: "32%" }} /><col style={{ width: "10%" }} /><col style={{ width: "10%" }} /><col style={{ width: "14%" }} /><col /></colgroup>
            <thead className="bg-violet-50 text-xs uppercase tracking-wide text-violet-900">
              <tr><th className="px-2 py-3"><input type="checkbox" aria-label="Select all FAQs" checked={items.length > 0 && selectedIds.length === items.length} onChange={(event) => setSelectedIds(event.target.checked ? items.map((item) => item.id) : [])} /></th><th className="px-2 py-3">Order</th><th className="px-2 py-3">Question</th><th className="px-2 py-3">Category</th><th className="px-2 py-3">Active</th><th className="px-2 py-3">Updated</th><th className="px-2 py-3">Actions</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {isLoading ? <tr><td colSpan={7} className="px-4 py-8 text-center text-slate-500">Loading FAQs...</td></tr>
                : items.length === 0 ? <tr><td colSpan={7} className="p-0"><AdminEmptyState title="No FAQs yet" description="Add one to publish the first answer." action={<AdminButton type="button" onClick={openCreate}>Add FAQ</AdminButton>} /></td></tr>
                : items.map((item, index) => (
                  <tr key={item.id} className="align-top">
                    <td className="px-2 py-4"><input type="checkbox" aria-label={`Select FAQ ${item.question}`} checked={selectedIds.includes(item.id)} onChange={(event) => setSelectedIds((current) => event.target.checked ? [...current, item.id] : current.filter((id) => id !== item.id))} /></td>
                    <td className="px-2 py-4 font-medium text-slate-700">{item.displayOrder}</td>
                    <td className="px-2 py-4"><p className="line-clamp-2 font-semibold text-slate-900">{item.question}</p><p className="mt-1 line-clamp-2 text-xs text-slate-500">{item.answer}</p></td>
                    <td className="px-2 py-4 text-slate-700">{item.category}</td>
                    <td className="px-2 py-4"><button type="button" onClick={() => void toggleActive(item)} aria-pressed={item.isActive}><AdminBadge variant={item.isActive ? "success" : "neutral"}>{item.isActive ? "Active" : "Inactive"}</AdminBadge></button></td>
                    <td className="px-2 py-4 text-xs text-slate-600">{new Date(item.updatedAt).toLocaleString("en-PH", { timeZone: "Asia/Manila" })}</td>
                    <td className="px-2 py-4"><div className="flex flex-wrap gap-1.5"><button type="button" onClick={() => void moveItem(item, -1)} disabled={index === 0} aria-label="Move up" className="rounded-md border px-2 py-1 disabled:opacity-40">↑</button><button type="button" onClick={() => void moveItem(item, 1)} disabled={index === items.length - 1} aria-label="Move down" className="rounded-md border px-2 py-1 disabled:opacity-40">↓</button><AdminButton type="button" variant="secondary" onClick={() => openEdit(item)} className="text-xs">Edit</AdminButton>{item.isActive ? <button type="button" onClick={() => void handleArchive(item)} className="rounded-md border border-slate-300 px-2.5 py-1 font-semibold text-slate-700">Archive</button> : null}</div></td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="space-y-3 xl:hidden">
        {isLoading ? <p className="text-sm text-slate-500">Loading FAQs...</p>
          : items.length === 0 ? <AdminEmptyState title="No FAQs yet" description="Add one to publish the first answer." action={<AdminButton type="button" onClick={openCreate}>Add FAQ</AdminButton>} />
          : items.map((item, index) => (
            <AdminCard key={item.id} className="p-4">
              <div className="flex items-start justify-between gap-3"><div className="min-w-0"><input type="checkbox" aria-label={`Select FAQ ${item.question}`} checked={selectedIds.includes(item.id)} onChange={(event) => setSelectedIds((current) => event.target.checked ? [...current, item.id] : current.filter((id) => id !== item.id))} /><p className="mt-2 font-semibold text-slate-900">{item.question}</p></div><AdminBadge variant={item.isActive ? "success" : "neutral"}>{item.isActive ? "Active" : "Inactive"}</AdminBadge></div>
              <p className="mt-2 text-sm text-slate-600">{item.answer}</p>
              <dl className="mt-3 grid grid-cols-2 gap-2 text-xs"><div><dt className="text-slate-500">Category</dt><dd className="mt-0.5 font-medium text-slate-800">{item.category}</dd></div><div><dt className="text-slate-500">Order</dt><dd className="mt-0.5 font-medium text-slate-800">{item.displayOrder}</dd></div><div className="col-span-2"><dt className="text-slate-500">Last updated</dt><dd className="mt-0.5 text-slate-800">{new Date(item.updatedAt).toLocaleString("en-PH", { timeZone: "Asia/Manila" })}</dd></div></dl>
              <div className="mt-3 flex flex-wrap gap-2"><button type="button" onClick={() => void moveItem(item, -1)} disabled={index === 0} aria-label="Move up" className="rounded-md border px-2 py-1 disabled:opacity-40">↑</button><button type="button" onClick={() => void moveItem(item, 1)} disabled={index === items.length - 1} aria-label="Move down" className="rounded-md border px-2 py-1 disabled:opacity-40">↓</button><AdminButton type="button" variant="secondary" onClick={() => openEdit(item)} className="text-xs">Edit</AdminButton>{item.isActive ? <button type="button" onClick={() => void handleArchive(item)} className="rounded-md border border-slate-300 px-2.5 py-1 font-semibold text-slate-700">Archive</button> : null}</div>
            </AdminCard>
          ))}
      </div>

      <AdminModal open={isModalOpen} size="lg" closeOnOutsideClick={false} title={editing ? "Edit FAQ" : "Add FAQ"} onClose={() => { if (!isSaving) resetForm(); }}>
        <form onSubmit={handleSave} className="space-y-4">
          <label className="block text-sm font-semibold text-slate-700">Question<input required maxLength={200} value={form.question} onChange={(event) => setForm((current) => ({ ...current, question: event.target.value }))} className="mt-1 w-full rounded-lg border px-3 py-2 font-normal" /><span className="text-xs font-normal text-slate-500">{form.question.length}/200</span></label>
          <label className="block text-sm font-semibold text-slate-700">Answer<textarea required maxLength={1000} rows={6} value={form.answer} onChange={(event) => setForm((current) => ({ ...current, answer: event.target.value }))} className="mt-1 w-full rounded-lg border px-3 py-2 font-normal" /><span className="text-xs font-normal text-slate-500">{form.answer.length}/1000</span></label>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-sm font-semibold text-slate-700">Category<select value={form.category} onChange={(event) => setForm((current) => ({ ...current, category: event.target.value as FaqCategory }))} className="mt-1 w-full rounded-lg border px-3 py-2 font-normal">{FAQ_CATEGORIES.map((value) => <option key={value}>{value}</option>)}</select></label>
            <label className="block text-sm font-semibold text-slate-700">Display order<input type="number" min={0} max={10000} required value={form.displayOrder} onChange={(event) => setForm((current) => ({ ...current, displayOrder: Number(event.target.value) }))} className="mt-1 w-full rounded-lg border px-3 py-2 font-normal" /></label>
          </div>
          <label className="flex items-center gap-3 text-sm font-semibold text-slate-700"><input type="checkbox" checked={form.isActive} onChange={(event) => setForm((current) => ({ ...current, isActive: event.target.checked }))} className="h-4 w-4 rounded border-slate-300 text-violet-700" />Publish this FAQ</label>
          {error ? <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div> : null}
          <div className="flex justify-end gap-3 border-t pt-4"><AdminButton type="button" variant="secondary" onClick={resetForm} disabled={isSaving}>Cancel</AdminButton><AdminButton type="submit" disabled={isSaving}>{isSaving ? "Saving..." : "Save FAQ"}</AdminButton></div>
        </form>
      </AdminModal>
    </AdminShell>
  );
}
