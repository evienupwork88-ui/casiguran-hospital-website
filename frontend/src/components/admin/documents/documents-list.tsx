import type { DocumentItem } from "@/lib/api/documents";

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
}: {
  items: DocumentItem[];
  isLoading: boolean;
  selectedIds: string[];
  onSelectAll: (checked: boolean) => void;
  onToggleSelection: (id: string, checked: boolean) => void;
  onEdit: (item: DocumentItem) => void;
  onDelete: (item: DocumentItem) => void;
}) {
  return (
    <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
      <table className="min-w-[720px] divide-y divide-slate-200">
        <thead className="bg-slate-50">
          <tr>
            <th className="w-10 px-4 py-3"><input type="checkbox" aria-label="Select all documents" checked={items.length > 0 && selectedIds.length === items.length} onChange={(event) => onSelectAll(event.target.checked)} /></th>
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
                <td className="px-4 py-4"><input type="checkbox" aria-label={`Select document ${item.title}`} checked={selectedIds.includes(item.id)} onChange={(event) => onToggleSelection(item.id, event.target.checked)} /></td>
                <td className="px-5 py-4 text-sm font-medium text-slate-900">
                  <span>{item.title}</span>
                  <code className="mt-1 block max-w-xs break-all text-xs font-normal text-slate-500">{item.filePath}</code>
                </td>
                <td className="px-5 py-4 text-sm text-slate-700">{DOCUMENT_CATEGORY_LABELS[item.category] ?? item.category}</td>
                <td className="px-5 py-4 text-sm text-slate-700">
                  <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">
                    {item.status}
                  </span>
                </td>
                <td className="px-5 py-4 text-right text-sm">
                  <button type="button" onClick={() => onEdit(item)} className="font-semibold text-violet-700 hover:text-violet-900">Edit</button>
                  <button type="button" onClick={() => onDelete(item)} className="ml-4 font-semibold text-red-700 hover:text-red-900">Delete</button>
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}
