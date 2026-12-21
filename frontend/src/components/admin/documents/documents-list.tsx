import type { DocumentItem } from "@/lib/api/documents";
import { AdminBadge, AdminButton, AdminCard, AdminEmptyState } from "@/components/admin/ui";

export const DOCUMENT_CATEGORY_LABELS: Record<string, string> = {
  report: "Report",
  policy: "Policy",
  citizens_charter: "Citizen's Charter",
  org_chart: "Org Chart",
  development_plan: "Hospital Development Plan",
  patient_rights: "Patient Rights",
  other: "Other",
};

export function DocumentsList({
  items,
  isLoading,
  selectedIds,
  onSelectAll,
  onToggleSelection,
  onEdit,
  onDelete,
  onAdd,
  addLabel,
}: {
  items: DocumentItem[];
  isLoading: boolean;
  selectedIds: string[];
  onSelectAll: (checked: boolean) => void;
  onToggleSelection: (id: string, checked: boolean) => void;
  onEdit: (item: DocumentItem) => void;
  onDelete: (item: DocumentItem) => void;
  onAdd: () => void;
  addLabel: string;
}) {
  if (isLoading) {
    return <AdminCard role="status" aria-busy="true" className="py-8 text-center text-sm text-slate-500">Loading documents...</AdminCard>;
  }

  if (items.length === 0) {
    return (
      <AdminEmptyState
        title="No documents yet"
        description="Add a document to share public reports, policies, and hospital resources."
        action={<AdminButton type="button" onClick={onAdd} className="whitespace-nowrap">{addLabel}</AdminButton>}
      />
    );
  }

  return (
    <>
      <div className="mb-3 flex items-center gap-2 xl:hidden">
        <label className="flex items-center gap-2 text-sm text-slate-600">
          <input
            type="checkbox"
            aria-label="Select all documents"
            checked={selectedIds.length === items.length}
            onChange={(event) => onSelectAll(event.target.checked)}
          />
          <span>Select all documents</span>
        </label>
      </div>
      <div className="grid gap-3 xl:hidden">
        {items.map((item) => (
          <AdminCard key={item.id} className="min-w-0 p-4">
            <div className="flex items-start justify-between gap-3">
              <h2 className="min-w-0 break-words text-sm font-semibold text-slate-900">{item.title}</h2>
              <input
                type="checkbox"
                aria-label={`Select document ${item.title}`}
                checked={selectedIds.includes(item.id)}
                onChange={(event) => onToggleSelection(item.id, event.target.checked)}
                className="mt-1 shrink-0"
              />
            </div>
            <code className="mt-2 block break-all text-xs text-slate-600">{item.filePath}</code>
            <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-3 gap-y-2 text-sm">
              <dt className="text-slate-500">Category</dt>
              <dd className="min-w-0 break-words text-slate-800">{DOCUMENT_CATEGORY_LABELS[item.category] ?? item.category}</dd>
              <dt className="text-slate-500">Status</dt>
              <dd><AdminBadge variant={item.status === "published" ? "success" : "neutral"}>{item.status === "published" ? "Published" : "Draft"}</AdminBadge></dd>
            </dl>
            <div className="mt-4 flex flex-wrap gap-2">
              <AdminButton type="button" variant="secondary" onClick={() => onEdit(item)}>Edit</AdminButton>
              <button type="button" onClick={() => onDelete(item)} className="rounded-lg border border-red-300 px-3.5 py-2 text-sm font-semibold text-red-800 hover:bg-red-50">Delete</button>
            </div>
          </AdminCard>
        ))}
      </div>

      <AdminCard className="hidden overflow-hidden !p-0 xl:block">
        <table className="w-full table-fixed divide-y divide-slate-200">
          <colgroup>
            <col style={{ width: "44px" }} />
            <col style={{ width: "42%" }} />
            <col style={{ width: "20%" }} />
            <col style={{ width: "14%" }} />
            <col style={{ width: "160px" }} />
          </colgroup>
          <thead className="bg-slate-50">
            <tr>
              <th className="px-3 py-3 text-left">
                <input type="checkbox" aria-label="Select all documents" checked={selectedIds.length === items.length} onChange={(event) => onSelectAll(event.target.checked)} />
              </th>
              <th className="px-4 py-3 text-left text-sm font-semibold text-slate-700">Title</th>
              <th className="px-4 py-3 text-left text-sm font-semibold text-slate-700">Category</th>
              <th className="px-4 py-3 text-left text-sm font-semibold text-slate-700">Status</th>
              <th className="px-3 py-3 text-right text-sm font-semibold text-slate-700">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {items.map((item) => (
              <tr key={item.id} className="hover:bg-slate-50">
                <td className="px-3 py-4">
                  <input type="checkbox" aria-label={`Select document ${item.title}`} checked={selectedIds.includes(item.id)} onChange={(event) => onToggleSelection(item.id, event.target.checked)} />
                </td>
                <td className="break-words px-4 py-4 text-sm font-medium text-slate-900">
                  <span>{item.title}</span>
                  <code className="mt-1 block break-all text-xs font-normal text-slate-500">{item.filePath}</code>
                </td>
                <td className="break-words px-4 py-4 text-sm text-slate-700">{DOCUMENT_CATEGORY_LABELS[item.category] ?? item.category}</td>
                <td className="px-4 py-4">
                  <AdminBadge variant={item.status === "published" ? "success" : "neutral"}>{item.status === "published" ? "Published" : "Draft"}</AdminBadge>
                </td>
                <td className="px-3 py-4 text-right">
                  <div className="flex items-center justify-end gap-2 whitespace-nowrap">
                    <AdminButton type="button" variant="secondary" onClick={() => onEdit(item)} className="!min-h-8 !px-2.5 !py-1.5 text-xs">Edit</AdminButton>
                    <button type="button" onClick={() => onDelete(item)} className="rounded-lg border border-red-300 px-2.5 py-1.5 text-xs font-semibold text-red-800 hover:bg-red-50">Delete</button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </AdminCard>
    </>
  );
}
