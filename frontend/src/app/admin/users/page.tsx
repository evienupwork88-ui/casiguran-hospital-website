"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { AdminShell } from "@/components/admin/admin-shell";
import { AdminBadge, AdminButton, AdminCard, AdminEmptyState, AdminModal } from "@/components/admin/ui";
import { useNotifications } from "@/components/providers/notification-provider";
import { createUser, deactivateUser, getAdminUsers, resetUserMfa, updateUser, type StaffUser } from "@/lib/api/users";

const emptyForm = {
  email: "",
  firstName: "",
  middleName: "",
  lastName: "",
  nameExtension: "",
  password: "",
  mfaCode: "",
  isActive: true,
};

const inputClassName = "mt-2 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-violet-500";
const labelClassName = "block text-sm font-medium text-slate-700";

export default function AdminUsersPage() {
  const [users, setUsers] = useState<StaffUser[]>([]);
  const [form, setForm] = useState(emptyForm);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [listError, setListError] = useState("");
  const [formError, setFormError] = useState("");
  const [editingUserId, setEditingUserId] = useState<string | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const authenticatorCodeRef = useRef<HTMLInputElement | null>(null);
  const { showSuccess, showError } = useNotifications();

  async function loadUsers() {
    try {
      const data = await getAdminUsers();
      setUsers(data);
      setListError("");
    } catch (err) {
      setListError(err instanceof Error ? err.message : "Unable to load users.");
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => {
    void loadUsers();
  }, []);

  useEffect(() => {
    if (!isModalOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [isModalOpen]);

  useEffect(() => {
    if (!isModalOpen || !editingUserId) return;
    const timeout = window.setTimeout(() => authenticatorCodeRef.current?.focus(), 0);
    return () => window.clearTimeout(timeout);
  }, [isModalOpen, editingUserId]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError("");
    setIsSubmitting(true);

    try {
      if (editingUserId) {
        await updateUser(editingUserId, {
          email: form.email,
          firstName: form.firstName,
          middleName: form.middleName,
          lastName: form.lastName,
          nameExtension: form.nameExtension,
          mfaCode: form.mfaCode,
          ...(form.password ? { password: form.password } : {}),
        });
        showSuccess("Staff account updated.", "Saved");
      } else {
        await createUser({
          email: form.email,
          firstName: form.firstName,
          middleName: form.middleName,
          lastName: form.lastName,
          nameExtension: form.nameExtension,
          password: form.password,
          isActive: form.isActive,
        });
        showSuccess("Editor account created.", "Saved");
      }
      setForm(emptyForm);
      setEditingUserId(null);
      setIsModalOpen(false);
      await loadUsers();
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to create user.";
      setFormError(message);
      if (editingUserId) setForm((current) => ({ ...current, mfaCode: "" }));
      showError(message, editingUserId ? "Unable to update user" : "Unable to create user");
    } finally {
      setIsSubmitting(false);
    }
  }

  function openCreate() {
    setEditingUserId(null);
    setForm(emptyForm);
    setFormError("");
    setIsModalOpen(true);
  }

  function beginEdit(user: StaffUser) {
    setEditingUserId(user.id);
    setForm({
      email: user.email,
      firstName: user.firstName,
      middleName: user.middleName,
      lastName: user.lastName,
      nameExtension: user.nameExtension,
      password: "",
      mfaCode: "",
      isActive: user.isActive,
    });
    setFormError("");
    setIsModalOpen(true);
  }

  function closeForm() {
    if (isSubmitting) return;
    setEditingUserId(null);
    setForm(emptyForm);
    setFormError("");
    setIsModalOpen(false);
  }

  async function handleToggleStatus(user: StaffUser) {
    const mfaCode = window.prompt("Enter the current 6-digit authenticator code to change this staff account.");
    if (mfaCode === null) return;
    if (!/^\d{6}$/.test(mfaCode.trim())) {
      showError("Enter the 6-digit code from your authenticator app.", "Authenticator code required");
      return;
    }

    try {
      await updateUser(user.id, { isActive: !user.isActive, mfaCode: mfaCode.trim() });
      showSuccess(`User ${user.isActive ? "disabled" : "enabled"}.`, "Status updated");
      await loadUsers();
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unable to update user status.";
      setListError(message);
      showError(message, "Unable to update status");
    }
  }

  async function handleDeactivate(user: StaffUser) {
    if (!user.isActive) return;
    if (!window.confirm(`Deactivate ${user.fullName}? They will be signed out and cannot sign in until you enable the account again.`)) return;
    const mfaCode = window.prompt("Enter the current 6-digit authenticator code to change this staff account.");
    if (mfaCode === null) return;
    if (!/^\d{6}$/.test(mfaCode.trim())) {
      showError("Enter the 6-digit code from your authenticator app.", "Authenticator code required");
      return;
    }

    try {
      await deactivateUser(user.id, mfaCode.trim());
      showSuccess("Staff user deactivated.", "Deactivated");
      await loadUsers();
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unable to deactivate user.";
      setListError(message);
      showError(message, "Unable to deactivate user");
    }
  }

  async function handleResetMfa(user: StaffUser) {
    if (!window.confirm(`Reset two-factor for ${user.fullName}? They will be signed out and must set up an authenticator app again at their next sign-in.`)) return;
    const mfaCode = window.prompt("Enter the current 6-digit authenticator code to change this staff account.");
    if (mfaCode === null) return;
    if (!/^\d{6}$/.test(mfaCode.trim())) {
      showError("Enter the 6-digit code from your authenticator app.", "Authenticator code required");
      return;
    }

    try {
      await resetUserMfa(user.id, mfaCode.trim());
      showSuccess("Two-factor reset", "Two-factor reset");
      await loadUsers();
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unable to reset two-factor enrollment.";
      setListError(message);
      showError(message, "Unable to reset two-factor");
    }
  }

  const formFields = (
    <form onSubmit={handleSubmit} className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <label className={labelClassName}>
          First name
          <input maxLength={100} autoComplete="given-name" value={form.firstName} onChange={(event) => setForm((current) => ({ ...current, firstName: event.target.value }))} className={inputClassName} required />
        </label>

        <label className={labelClassName}>
          Middle name <span className="font-normal text-slate-500">(optional)</span>
          <input maxLength={100} autoComplete="additional-name" value={form.middleName} onChange={(event) => setForm((current) => ({ ...current, middleName: event.target.value }))} className={inputClassName} />
        </label>

        <label className={labelClassName}>
          Last name
          <input maxLength={100} autoComplete="family-name" value={form.lastName} onChange={(event) => setForm((current) => ({ ...current, lastName: event.target.value }))} className={inputClassName} required />
        </label>

        <label className={labelClassName}>
          Name extension <span className="font-normal text-slate-500">(optional, e.g. Jr., III)</span>
          <input maxLength={30} autoComplete="honorific-suffix" value={form.nameExtension} onChange={(event) => setForm((current) => ({ ...current, nameExtension: event.target.value }))} className={inputClassName} />
        </label>

        <label className={labelClassName}>
          Email
          <input maxLength={254} type="email" autoComplete="email" value={form.email} onChange={(event) => setForm((current) => ({ ...current, email: event.target.value }))} className={inputClassName} required />
        </label>

        <label className={labelClassName}>
          Password
          <input type="password" autoComplete="new-password" minLength={12} maxLength={128} value={form.password} onChange={(event) => setForm((current) => ({ ...current, password: event.target.value }))} className={inputClassName} required={!editingUserId} />
          <span className="mt-1 block text-xs font-normal text-slate-500">{editingUserId ? "Leave blank to keep the current password. New passwords must be at least 12 characters." : "Use at least 12 characters."}</span>
        </label>

        {editingUserId ? (
          <label className={labelClassName}>
            Authenticator code
            <input
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              ref={authenticatorCodeRef}
              pattern="[0-9]{6}"
              maxLength={6}
              value={form.mfaCode}
              onChange={(event) => setForm((current) => ({ ...current, mfaCode: event.target.value.replace(/\D/g, "") }))}
              className={`${inputClassName} tracking-[0.3em]`}
              aria-describedby="staff-edit-mfa-help"
              required
            />
            <span id="staff-edit-mfa-help" className="mt-1 block text-xs font-normal text-slate-500">Enter a fresh 6-digit code for every save.</span>
          </label>
        ) : null}
      </div>

      {formError ? <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{formError}</div> : null}
      <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
        <AdminButton type="button" variant="secondary" onClick={closeForm} disabled={isSubmitting}>Cancel</AdminButton>
        <AdminButton type="submit" disabled={isSubmitting}>{isSubmitting ? "Saving..." : editingUserId ? "Save changes" : "Create editor"}</AdminButton>
      </div>
    </form>
  );

  return (
    <AdminShell title="Staff Users">
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="max-w-3xl text-sm leading-6 text-slate-600">Only Editor accounts can be created here. The single Admin account is managed separately. Existing accounts can be edited here, but the Admin cannot be disabled or demoted.</p>
          <AdminButton type="button" onClick={openCreate} className="whitespace-nowrap">Add editor</AdminButton>
        </div>

        {listError ? <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{listError}</div> : null}

        <div className="hidden xl:block">
          <div className="overflow-x-auto rounded-xl border border-violet-200 bg-white">
            <table className="w-full table-fixed text-left text-sm">
              <colgroup><col style={{ width: "38%" }} /><col style={{ width: "14%" }} /><col style={{ width: "14%" }} /><col style={{ width: "34%" }} /></colgroup>
              <thead className="bg-violet-50 text-violet-950">
                <tr>
                  <th className="px-4 py-3 font-semibold">Name</th>
                  <th className="px-4 py-3 font-semibold">Role</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {isLoading ? <tr><td colSpan={4} className="px-4 py-8 text-center text-slate-500">Loading users...</td></tr>
                  : users.length === 0 ? <tr><td colSpan={4} className="p-0"><AdminEmptyState title="No staff users yet" description="Create an Editor account to get started." action={<AdminButton type="button" onClick={openCreate}>Add editor</AdminButton>} /></td></tr>
                    : users.map((user) => (
                      <tr key={user.id} className="align-top hover:bg-slate-50">
                        <td className="break-words px-4 py-4"><p className="font-medium text-slate-900">{user.fullName}</p><p className="break-all text-sm text-slate-500">{user.email}</p></td>
                        <td className="px-4 py-4 capitalize text-slate-700">{user.role}</td>
                        <td className="px-4 py-4"><AdminBadge variant={user.isActive ? "success" : "neutral"}>{user.isActive ? "Active" : "Inactive"}</AdminBadge></td>
                        <td className="px-4 py-4">
                          <div className="flex flex-wrap justify-end gap-2">
                            <AdminButton type="button" variant="secondary" onClick={() => beginEdit(user)}>Edit</AdminButton>
                            {user.role === "editor" ? (
                              <>
                                <AdminButton type="button" variant="secondary" onClick={() => void handleToggleStatus(user)}>{user.isActive ? "Disable" : "Enable"}</AdminButton>
                                <AdminButton type="button" variant="secondary" onClick={() => void handleResetMfa(user)}>Reset two-factor</AdminButton>
                                <button type="button" onClick={() => void handleDeactivate(user)} disabled={!user.isActive} className="inline-flex min-h-9 items-center justify-center rounded-lg border border-red-300 bg-white px-3.5 py-2 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-white">Deactivate</button>
                              </>
                            ) : null}
                          </div>
                        </td>
                      </tr>
                    ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="space-y-3 xl:hidden">
          {isLoading ? <AdminCard role="status" className="text-sm text-slate-500">Loading users...</AdminCard>
            : users.length === 0 ? <AdminEmptyState title="No staff users yet" description="Create an Editor account to get started." action={<AdminButton type="button" onClick={openCreate}>Add editor</AdminButton>} />
              : users.map((user) => (
                <AdminCard key={user.id}>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0"><p className="break-words font-semibold text-slate-900">{user.fullName}</p><p className="break-all text-sm text-slate-600">{user.email}</p></div>
                    <AdminBadge variant={user.isActive ? "success" : "neutral"}>{user.isActive ? "Active" : "Inactive"}</AdminBadge>
                  </div>
                  <p className="mt-3 text-sm text-slate-600">Role: <span className="capitalize text-slate-900">{user.role}</span></p>
                  <div className="mt-4 flex flex-wrap gap-2">
                    <AdminButton type="button" variant="secondary" onClick={() => beginEdit(user)}>Edit</AdminButton>
                    {user.role === "editor" ? (
                      <>
                        <AdminButton type="button" variant="secondary" onClick={() => void handleToggleStatus(user)}>{user.isActive ? "Disable" : "Enable"}</AdminButton>
                        <AdminButton type="button" variant="secondary" onClick={() => void handleResetMfa(user)}>Reset two-factor</AdminButton>
                        <button type="button" onClick={() => void handleDeactivate(user)} disabled={!user.isActive} className="inline-flex min-h-9 items-center justify-center rounded-lg border border-red-300 bg-white px-3.5 py-2 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-white">Deactivate</button>
                      </>
                    ) : null}
                  </div>
                </AdminCard>
              ))}
        </div>

        <Link href="/admin/content" className="inline-block text-sm font-medium text-violet-700 hover:text-violet-800">Back to content overview</Link>
      </div>

      <AdminModal open={isModalOpen} size="lg" closeOnOutsideClick={false} title={editingUserId ? "Edit staff account" : "Create editor account"} onClose={closeForm}>
        {formFields}
      </AdminModal>
    </AdminShell>
  );
}
