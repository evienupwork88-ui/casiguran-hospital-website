"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Download, Plus, RefreshCw, ShieldAlert, Trash2, UserPlus } from "lucide-react";
import { AdminShell } from "@/components/admin/admin-shell";
import { AdminBadge, AdminButton, AdminCard, AdminModal, AdminTable } from "@/components/admin/ui";
import { canManageMedicalActivityData } from "@/lib/admin-permissions";
import { ApiRequestError, getMe, logout, type AuthUser } from "@/lib/api/auth";
import { useNotifications } from "@/components/providers/notification-provider";
import {
  addMedicalFollowUp,
  deleteMedicalActivity,
  downloadMedicalRegistrationsCsv,
  getAdminMedicalActivities,
  getAdminMedicalSummary,
  getMedicalRegistrations,
  getMedicalStorageStatus,
  reviewMedicalRegistration,
  saveMedicalActivity,
  updateMedicalAttendance,
  type ActivityInput,
  type MedicalActivity,
  type MedicalRegistration,
} from "@/lib/api/medical-activities";

type Summary = Awaited<ReturnType<typeof getAdminMedicalSummary>>;
type Storage = Awaited<ReturnType<typeof getMedicalStorageStatus>>;
type RegistrationFilters = { activityId: string; status: MedicalRegistration["status"] | ""; search: string; participantType: MedicalRegistration["participantType"] | "" };
type ActivityForm = Omit<ActivityInput, "registrationOpensAt" | "registrationClosesAt"> & { registrationOpensAt: string; registrationClosesAt: string };
type PatientForm = {
  firstName: string;
  middleName: string;
  lastName: string;
  nameExtension: string;
  dateOfBirth: string;
  sex: "female" | "male" | "intersex" | "prefer_not_to_say" | "";
  address: string;
  contactNumber: string;
  email: string;
  emailConsent: boolean;
  reason: string;
  medicalConcern: string;
};

const blankActivity: ActivityForm = {
  title: "",
  description: "",
  assignedSpecialist: "",
  activityDate: "",
  capacity: 0,
  status: "draft",
  registrationOpen: false,
  registrationOpensAt: "",
  registrationClosesAt: "",
  includeFollowUpsInCapacity: false,
  queueManagementEnabled: false,
};
const blankPatient: PatientForm = {
  firstName: "",
  middleName: "",
  lastName: "",
  nameExtension: "",
  dateOfBirth: "",
  sex: "",
  address: "",
  contactNumber: "",
  email: "",
  emailConsent: false,
  reason: "",
  medicalConcern: "",
};
const declineReasons = [
  ["existing_patient", "Existing patient / follow-up"],
  ["duplicate_registration", "Possible duplicate registration"],
  ["incomplete_information", "Incomplete information"],
  ["invalid_contact", "Invalid contact information"],
  ["eligibility", "Eligibility requirements not met"],
  ["other", "Other"],
] as const;

function localDateTime(value: string | null) {
  if (!value) return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

function dateTimeIso(value: string) {
  return value ? new Date(value).toISOString() : null;
}

function formatDate(value: string) {
  return new Date(`${value}T12:00:00+08:00`).toLocaleDateString("en-PH", { timeZone: "Asia/Manila", dateStyle: "medium" });
}

export default function AdminMedicalActivitiesPage() {
  const router = useRouter();
  const { showSuccess, showError } = useNotifications();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [activities, setActivities] = useState<MedicalActivity[]>([]);
  const [registrations, setRegistrations] = useState<MedicalRegistration[]>([]);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [storage, setStorage] = useState<Storage | null>(null);
  const [filters, setFilters] = useState<RegistrationFilters>({ activityId: "", status: "", search: "", participantType: "" });
  const [activityForm, setActivityForm] = useState<ActivityForm>(blankActivity);
  const [patientForm, setPatientForm] = useState<PatientForm>(blankPatient);
  const [editingActivity, setEditingActivity] = useState<MedicalActivity | null>(null);
  const [isActivityModalOpen, setIsActivityModalOpen] = useState(false);
  const [isFollowUpModalOpen, setIsFollowUpModalOpen] = useState(false);
  const [declining, setDeclining] = useState<MedicalRegistration | null>(null);
  const [declineReason, setDeclineReason] = useState<(typeof declineReasons)[number][0]>("other");
  const [declineRemarks, setDeclineRemarks] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [deletingActivityId, setDeletingActivityId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const selectedActivity = useMemo(() => activities.find((item) => item.id === filters.activityId) ?? null, [activities, filters.activityId]);

  const loadData = useCallback(async () => {
    setError("");
    try {
      const [nextActivities, nextSummary, nextStorage] = await Promise.all([
        getAdminMedicalActivities(),
        getAdminMedicalSummary(),
        getMedicalStorageStatus(),
      ]);
      setActivities(nextActivities);
      setSummary(nextSummary);
      setStorage(nextStorage);
      const nextRegistrations = await getMedicalRegistrations(filters);
      setRegistrations(nextRegistrations);
    } catch (err) {
      if (err instanceof ApiRequestError && err.status === 401) {
        router.replace("/admin/login");
        return;
      }
      setError(err instanceof Error ? err.message : "Unable to load medical activity management.");
    } finally {
      setIsLoading(false);
    }
  }, [filters, router]);

  useEffect(() => {
    getMe().then(setUser).catch((err: unknown) => {
      if (err instanceof ApiRequestError && err.status === 401) router.replace("/admin/login");
      else setError(err instanceof Error ? err.message : "Unable to verify your Admin session.");
    });
  }, [router]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  async function handleLogout() {
    setIsLoggingOut(true);
    try {
      await logout();
      router.push("/admin/login");
      router.refresh();
    } catch (err) {
      showError(err instanceof Error ? err.message : "Unable to log out.", "Logout failed");
    } finally {
      setIsLoggingOut(false);
    }
  }

  function openCreateActivity(template: "eye" | "consultation" | "blank" = "blank") {
    setEditingActivity(null);
    setActivityForm({
      ...blankActivity,
      ...(template === "eye" ? {
        title: "Free Eye Check-up",
        description: "Free eye consultation and examination conducted in coordination with a visiting eye specialist.",
        capacity: 30,
      } : {}),
      ...(template === "consultation" ? {
        title: "Free Medical Consultation and Selected Surgical Procedures",
        description: "Free consultation and selected surgical procedures for patients with lumps, wounds, hernias, and gallstones. Any procedure is subject to final assessment by the attending physician.",
      } : {}),
    });
    setIsActivityModalOpen(true);
  }

  function openEditActivity(activity: MedicalActivity) {
    setEditingActivity(activity);
    setActivityForm({
      title: activity.title,
      description: activity.description,
      assignedSpecialist: activity.assignedSpecialist ?? "",
      activityDate: activity.activityDate,
      capacity: activity.capacity,
      status: activity.status,
      registrationOpen: activity.registrationOpen,
      registrationOpensAt: localDateTime(activity.registrationOpensAt),
      registrationClosesAt: localDateTime(activity.registrationClosesAt),
      includeFollowUpsInCapacity: activity.includeFollowUpsInCapacity,
      queueManagementEnabled: activity.queueManagementEnabled,
    });
    setIsActivityModalOpen(true);
  }

  async function handleDeleteActivity(activity: MedicalActivity) {
    const confirmed = window.confirm(
      `Delete "${activity.title}" and ALL registrations linked to it? This permanently deletes the associated patient records from the active database and cannot be undone. Configured backups may retain copies until they expire.`,
    );
    if (!confirmed) return;
    setDeletingActivityId(activity.id);
    try {
      await deleteMedicalActivity(activity.id);
      if (filters.activityId === activity.id) {
        setFilters((current) => ({ ...current, activityId: "" }));
      }
      showSuccess("Medical activity and linked registrations deleted.", "Deleted");
      await loadData();
    } catch (err) {
      showError(err instanceof Error ? err.message : "Unable to delete the medical activity.", "Delete failed");
    } finally {
      setDeletingActivityId(null);
    }
  }

  async function saveActivity(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setIsSaving(true);
    setError("");
    try {
      const result = await saveMedicalActivity({
        ...activityForm,
        registrationOpensAt: dateTimeIso(activityForm.registrationOpensAt),
        registrationClosesAt: dateTimeIso(activityForm.registrationClosesAt),
      }, editingActivity?.id);
      setIsActivityModalOpen(false);
      if (editingActivity && result.emailNotifications) {
        const { accepted, notSent, recipientLookupFailed } = result.emailNotifications;
        showSuccess(`Activity updated. ${accepted} notification(s) accepted by email service.`, "Saved");
        if (notSent || recipientLookupFailed) {
          showError("Some participant notifications could not be submitted. Review server logs and contact affected participants if needed.", "Notification issue");
        }
      } else {
        showSuccess(editingActivity ? "Medical activity updated." : "Medical activity created.", "Saved");
      }
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to save the medical activity.");
    } finally {
      setIsSaving(false);
    }
  }

  async function refreshRegistrations(nextFilters = filters) {
    try {
      setRegistrations(await getMedicalRegistrations(nextFilters));
      setSummary(await getAdminMedicalSummary());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to refresh registrations.");
    }
  }

  async function handleReview(registration: MedicalRegistration, action: "approve" | "cancel") {
    const message = action === "approve"
      ? `Approve ${registration.fullName}? This reserves one slot.`
      : `Cancel the approved registration for ${registration.fullName}?`;
    if (!window.confirm(message)) return;
    try {
      await reviewMedicalRegistration(registration.id, action);
      showSuccess(action === "approve" ? "Registration approved." : "Registration cancelled.", "Updated");
      await loadData();
    } catch (err) {
      showError(err instanceof Error ? err.message : "Unable to update registration.", "Update failed");
    }
  }

  async function handleDecline(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!declining) return;
    setIsSaving(true);
    try {
      await reviewMedicalRegistration(declining.id, "decline", { reason: declineReason, remarks: declineRemarks });
      setDeclining(null);
      setDeclineRemarks("");
      showSuccess("Registration declined.", "Updated");
      await loadData();
    } catch (err) {
      showError(err instanceof Error ? err.message : "Unable to decline registration.", "Update failed");
    } finally {
      setIsSaving(false);
    }
  }

  async function handleAttendance(registration: MedicalRegistration, status: MedicalRegistration["attendanceStatus"], queueText: string) {
    try {
      await updateMedicalAttendance(registration.id, status, queueText ? Number(queueText) : null);
      showSuccess("Attendance updated.", "Saved");
      await refreshRegistrations();
    } catch (err) {
      showError(err instanceof Error ? err.message : "Unable to update attendance.", "Update failed");
    }
  }

  async function handleAddFollowUp(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!filters.activityId || !patientForm.sex) return;
    setIsSaving(true);
    try {
      await addMedicalFollowUp({
        ...patientForm,
        activityId: filters.activityId,
        sex: patientForm.sex,
        email: patientForm.email.trim() || undefined,
      });
      setPatientForm(blankPatient);
      setIsFollowUpModalOpen(false);
      showSuccess("Hospital-managed follow-up patient added.", "Added");
      await loadData();
    } catch (err) {
      showError(err instanceof Error ? err.message : "Unable to add follow-up patient.", "Add failed");
    } finally {
      setIsSaving(false);
    }
  }

  async function exportCsv() {
    try {
      const blob = await downloadMedicalRegistrationsCsv(filters);
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = "medical-activity-registrations.csv";
      anchor.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      showError(err instanceof Error ? err.message : "Unable to export registrations.", "Export failed");
    }
  }

  if (!user) {
    return <div className="flex min-h-screen items-center justify-center bg-slate-100 text-slate-700">{error || "Checking Admin session..."}</div>;
  }

  const canManagePatientData = canManageMedicalActivityData(user.role);

  return (
    <AdminShell title="Medical Activities Management" user={user} onLogout={handleLogout} isLoggingOut={isLoggingOut}>
      <div className="space-y-6">
        <section className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm leading-5 text-red-950">
          <div className="flex items-start gap-2.5"><ShieldAlert size={18} className="mt-0.5 shrink-0" /><div>
            <p className="font-bold">Confidential patient information</p>
            <p>Authorized staff only. Do not copy patient details into notes, requests, or other systems.</p>
          </div></div>
        </section>

        {storage && !storage.encryptionKeyConfigured ? (
          <section role="alert" className="rounded-2xl border border-amber-300 bg-amber-50 p-5 text-sm leading-6 text-amber-950">
            <h2 className="font-bold">Public registration is disabled</h2>
            <p className="mt-1">Set the server-only MEDICAL_DATA_ENCRYPTION_KEY before storing patient records.</p>
          </section>
        ) : null}

        {error ? <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">{error}</p> : null}

        <section className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6">
          {[
            ["Active activities", summary?.totalActiveActivities ?? 0],
            ["Total registrations", summary?.totalRegistrations ?? 0],
            ["Pending verification", summary?.pendingRegistrations ?? 0],
            ["Approved", summary?.approvedRegistrations ?? 0],
            ["Declined", summary?.declinedRegistrations ?? 0],
            ["Remaining slots", summary?.remainingSlots ?? 0],
          ].map(([label, count]) => (
            <AdminCard key={label} className="min-w-0 p-3">
              <p className="text-[11px] font-semibold leading-4 text-slate-500">{label}</p>
              <p className="mt-1 text-xl font-semibold text-slate-900">{isLoading ? "—" : count}</p>
            </AdminCard>
          ))}
        </section>

        <section className="rounded-2xl border border-violet-200 bg-white p-5 shadow-sm">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div><h2 className="text-xl font-semibold text-slate-900">Activities</h2><p className="mt-1 text-sm text-slate-600">Create each event separately. Dates and capacities are managed per activity.</p></div>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => openCreateActivity("eye")} className="rounded-lg border border-violet-300 px-3 py-2 text-sm font-semibold text-violet-800">New eye check-up</button>
              <button type="button" onClick={() => openCreateActivity("consultation")} className="rounded-lg border border-violet-300 px-3 py-2 text-sm font-semibold text-violet-800">New consultation mission</button>
              <button type="button" onClick={() => openCreateActivity()} className="inline-flex items-center gap-2 rounded-lg bg-violet-700 px-3 py-2 text-sm font-semibold text-white"><Plus size={16} /> Other activity</button>
            </div>
          </div>
          <div className="mt-4 grid gap-3 lg:grid-cols-2">
            {isLoading ? <p className="text-sm text-slate-500">Loading activities...</p> : activities.length === 0 ? <p className="rounded-lg border border-dashed p-5 text-sm text-slate-600">No activities yet. Create a draft, add its confirmed date and capacity, then publish when ready.</p>
              : activities.map((activity) => (
                <article key={activity.id} className="rounded-xl border border-slate-200 p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div><h3 className="font-semibold text-slate-900">{activity.title}</h3><p className="mt-1 text-xs text-slate-500">{formatDate(activity.activityDate)} · {activity.status}</p></div>
                    <div className="flex gap-2">
                      <button type="button" onClick={() => openEditActivity(activity)} className="rounded-lg border px-3 py-1.5 text-xs font-semibold text-violet-800">Edit</button>
                      {canManagePatientData ? (
                        <button type="button" disabled={deletingActivityId === activity.id} onClick={() => void handleDeleteActivity(activity)} className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-700 disabled:opacity-50">
                          <Trash2 size={13} />{deletingActivityId === activity.id ? "Deleting..." : "Delete"}
                        </button>
                      ) : null}
                    </div>
                  </div>
                  <p className="mt-3 line-clamp-2 text-sm text-slate-600">{activity.description}</p>
                  <div className="mt-4 grid grid-cols-3 gap-2 border-t pt-3 text-center text-xs">
                    <div><p className="text-slate-500">Approved</p><p className="mt-1 font-bold text-slate-900">{activity.approvedRegistrations}/{activity.capacity}</p></div>
                    <div><p className="text-slate-500">Pending</p><p className="mt-1 font-bold text-slate-900">{activity.pendingRegistrations}</p></div>
                    <div><p className="text-slate-500">Remaining</p><p className="mt-1 font-bold text-slate-900">{activity.remainingSlots}</p></div>
                  </div>
                  <p className="mt-3 text-xs font-medium text-violet-800">{activity.registrationOpen ? "Registration switch: open" : "Registration switch: closed"} · {activity.registrationStatus.replaceAll("_", " ")}</p>
                </article>
              ))}
          </div>
        </section>

        <section className="rounded-2xl border border-violet-200 bg-white p-5 shadow-sm">
          <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-end">
            <div><h2 className="text-xl font-semibold text-slate-900">Patient registrations</h2><p className="mt-1 text-sm text-slate-600">Online new-patient registrations and hospital-managed follow-ups.</p></div>
            <div className="flex flex-wrap gap-2">
              <button type="button" disabled={!filters.activityId || !storage?.encryptionKeyConfigured} onClick={() => setIsFollowUpModalOpen(true)} className="inline-flex items-center gap-2 rounded-lg border border-violet-300 px-3 py-2 text-sm font-semibold text-violet-800 disabled:opacity-50"><UserPlus size={16} /> Add follow-up patient</button>
              {canManagePatientData ? <button type="button" onClick={() => void exportCsv()} className="inline-flex items-center gap-2 rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700"><Download size={16} /> Export CSV</button> : null}
              <button type="button" onClick={() => void loadData()} className="inline-flex items-center gap-2 rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700"><RefreshCw size={16} /> Refresh</button>
            </div>
          </div>
          <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
            <label className="text-xs font-semibold text-slate-600">Activity
              <select value={filters.activityId} onChange={(event) => setFilters((current) => ({ ...current, activityId: event.target.value }))} className="mt-1 w-full rounded-lg border bg-white px-3 py-2.5 text-sm font-normal text-slate-900">
                <option value="">All activities</option>{activities.map((activity) => <option key={activity.id} value={activity.id}>{activity.title}</option>)}
              </select>
            </label>
            <label className="text-xs font-semibold text-slate-600">Status
              <select value={filters.status} onChange={(event) => setFilters((current) => ({ ...current, status: event.target.value as RegistrationFilters["status"] }))} className="mt-1 w-full rounded-lg border bg-white px-3 py-2.5 text-sm font-normal text-slate-900">
                <option value="">All statuses</option><option value="pending_verification">Pending verification</option><option value="approved">Approved</option><option value="declined">Declined</option><option value="cancelled">Cancelled</option>
              </select>
            </label>
            <label className="text-xs font-semibold text-slate-600">Participant type
              <select value={filters.participantType} onChange={(event) => setFilters((current) => ({ ...current, participantType: event.target.value as RegistrationFilters["participantType"] }))} className="mt-1 w-full rounded-lg border bg-white px-3 py-2.5 text-sm font-normal text-slate-900">
                <option value="">All types</option><option value="new_online">New online registration</option><option value="hospital_follow_up">Hospital-managed follow-up</option>
              </select>
            </label>
            <label className="text-xs font-semibold text-slate-600">Search name or reference
              <input value={filters.search} onChange={(event) => setFilters((current) => ({ ...current, search: event.target.value }))} placeholder="Search..." className="mt-1 w-full rounded-lg border px-3 py-2.5 text-sm font-normal text-slate-900" />
            </label>
          </div>
          <p className="mt-3 text-xs text-slate-500">Possible duplicates are a staff review warning only; matching names do not automatically reject a registration.</p>
          <div className="mt-4 hidden xl:block">
            <AdminTable wrapperClassName="overflow-x-auto" className="table-fixed">
              <colgroup><col className="w-[17%]" /><col className="w-[14%]" /><col className="w-[15%]" /><col className="w-[13%]" /><col className="w-[12%]" /><col className="w-[16%]" /><col className="w-[13%]" /></colgroup>
              <thead className="bg-violet-50 text-xs uppercase tracking-wide text-violet-950"><tr><th className="px-2 py-2.5">Patient</th><th className="px-2 py-2.5">Type / reference</th><th className="px-2 py-2.5">Activity</th><th className="px-2 py-2.5">Contact</th><th className="px-2 py-2.5">Status</th><th className="px-2 py-2.5">Attendance</th><th className="px-2 py-2.5">Actions</th></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {isLoading ? <tr><td colSpan={7} className="px-3 py-8 text-center text-slate-500">Loading patient registrations...</td></tr>
                  : registrations.length === 0 ? <tr><td colSpan={7} className="px-3 py-8 text-center text-slate-500">No registrations match these filters.</td></tr>
                    : registrations.map((registration) => (
                      <tr key={registration.id} className="align-top">
                        <td className="break-words px-2 py-3"><p className="font-semibold text-slate-900">{registration.fullName}</p>{registration.possibleDuplicate ? <AdminBadge variant="warning" className="mt-1">Possible duplicate</AdminBadge> : null}<p className="mt-1 text-xs text-slate-600">DOB {registration.dateOfBirth} · Age {registration.age} · {registration.sex.replaceAll("_", " ")}</p></td>
                        <td className="break-words px-2 py-3"><p className="font-medium">{registration.participantType === "new_online" ? "New online" : "Follow-up"}</p><p className="mt-1 break-all font-mono text-xs text-slate-500">{registration.reference ?? "Internal"}</p></td>
                        <td className="break-words px-2 py-3">{activities.find((activity) => activity.id === registration.activityId)?.title ?? "Activity"}</td>
                        <td className="break-words px-2 py-3"><p>{registration.contactNumber}</p>{registration.email ? <p className="mt-1 break-all text-xs text-slate-600">{registration.email} (consented)</p> : null}</td>
                        <td className="break-words px-2 py-3"><AdminBadge variant={registration.status === "approved" ? "success" : registration.status === "declined" ? "danger" : "neutral"}>{registration.status.replaceAll("_", " ")}</AdminBadge>{registration.declineReason ? <p className="mt-1 text-xs text-slate-600">{registration.declineReason.replaceAll("_", " ")}</p> : null}{registration.administrativeRemarks ? <p className="mt-1 text-xs text-slate-600">{registration.administrativeRemarks}</p> : null}</td>
                        <td className="px-2 py-3">{registration.status === "approved" ? <div className="space-y-1.5"><select value={registration.attendanceStatus} onChange={(event) => void handleAttendance(registration, event.target.value as MedicalRegistration["attendanceStatus"], registration.queueNumber ? String(registration.queueNumber) : "")} className="w-full rounded-lg border px-1 py-1.5 text-xs"><option value="not_marked">Not marked</option><option value="arrived">Arrived</option><option value="attended">Attended</option><option value="absent">Absent</option></select>{selectedActivity?.queueManagementEnabled ? <label className="flex items-center gap-1 text-xs text-slate-500">Queue #<input type="number" min={1} value={registration.queueNumber ?? ""} onChange={(event) => void handleAttendance(registration, registration.attendanceStatus, event.target.value)} className="w-12 min-w-0 rounded border px-1 py-1 text-slate-900" /></label> : null}</div> : <span className="text-xs text-slate-400">—</span>}</td>
                        <td className="px-2 py-3"><div className="flex flex-wrap gap-1">{registration.status === "pending_verification" ? <><AdminButton onClick={() => void handleReview(registration, "approve")} className="!min-h-8 !px-2 !py-1 text-xs">Accept</AdminButton><button type="button" onClick={() => { setDeclining(registration); setDeclineReason("other"); setDeclineRemarks(""); }} className="rounded-md border border-red-300 px-2 py-1.5 text-xs font-semibold text-red-800">Decline</button></> : null}{registration.status === "approved" ? <AdminButton variant="secondary" onClick={() => void handleReview(registration, "cancel")} className="!min-h-8 !px-2 !py-1 text-xs">Cancel</AdminButton> : null}</div></td>
                      </tr>
                    ))}
              </tbody>
            </AdminTable>
          </div>
          <div className="mt-4 space-y-3 xl:hidden">
            {isLoading ? <p className="text-sm text-slate-500">Loading patient registrations...</p> : registrations.length === 0 ? <p className="text-sm text-slate-500">No registrations match these filters.</p> : registrations.map((registration) => (
              <AdminCard key={registration.id} className="p-4">
                <div className="flex items-start justify-between gap-3"><div><p className="font-semibold text-slate-900">{registration.fullName}</p>{registration.possibleDuplicate ? <AdminBadge variant="warning" className="mt-1">Possible duplicate</AdminBadge> : null}<p className="mt-1 text-xs text-slate-600">{registration.participantType === "new_online" ? "New online" : "Hospital follow-up"} · {registration.reference ?? "Internal"}</p></div><AdminBadge variant={registration.status === "approved" ? "success" : registration.status === "declined" ? "danger" : "neutral"}>{registration.status.replaceAll("_", " ")}</AdminBadge></div>
                <p className="mt-2 text-xs text-slate-600">DOB {registration.dateOfBirth} · Age {registration.age} · {registration.sex.replaceAll("_", " ")}</p>
                <dl className="mt-3 grid grid-cols-2 gap-2 text-xs"><div><dt className="text-slate-500">Activity</dt><dd className="mt-0.5 font-medium text-slate-800">{activities.find((activity) => activity.id === registration.activityId)?.title ?? "Activity"}</dd></div><div><dt className="text-slate-500">Contact</dt><dd className="mt-0.5 break-words text-slate-800">{registration.contactNumber}</dd></div></dl>
                {registration.email ? <p className="mt-2 break-all text-xs text-slate-600">{registration.email} (consented)</p> : null}
                {registration.declineReason ? <p className="mt-2 text-xs text-slate-600">Decline reason: {registration.declineReason.replaceAll("_", " ")}</p> : null}
                {registration.administrativeRemarks ? <p className="mt-1 text-xs text-slate-600">Remarks: {registration.administrativeRemarks}</p> : null}
                {registration.status === "approved" ? <div className="mt-3 space-y-2"><label className="block text-xs text-slate-600">Attendance<select value={registration.attendanceStatus} onChange={(event) => void handleAttendance(registration, event.target.value as MedicalRegistration["attendanceStatus"], registration.queueNumber ? String(registration.queueNumber) : "")} className="mt-1 block w-full rounded-lg border px-2 py-2"><option value="not_marked">Not marked</option><option value="arrived">Arrived</option><option value="attended">Attended</option><option value="absent">Absent</option></select></label>{selectedActivity?.queueManagementEnabled ? <label className="block text-xs text-slate-600">Queue #<input type="number" min={1} value={registration.queueNumber ?? ""} onChange={(event) => void handleAttendance(registration, registration.attendanceStatus, event.target.value)} className="ml-2 w-20 rounded border px-2 py-1.5 text-slate-900" /></label> : null}</div> : null}
                <div className="mt-3 flex flex-wrap gap-2">{registration.status === "pending_verification" ? <><AdminButton onClick={() => void handleReview(registration, "approve")} className="text-xs">Accept</AdminButton><button type="button" onClick={() => { setDeclining(registration); setDeclineReason("other"); setDeclineRemarks(""); }} className="rounded-lg border border-red-300 px-3 py-2 text-xs font-semibold text-red-800">Decline</button></> : null}{registration.status === "approved" ? <AdminButton variant="secondary" onClick={() => void handleReview(registration, "cancel")} className="text-xs">Cancel</AdminButton> : null}</div>
              </AdminCard>
            ))}
          </div>
        </section>
      </div>

      <AdminModal open={isActivityModalOpen} size="lg" closeOnOutsideClick={false} title={editingActivity ? "Edit medical activity" : "Create medical activity"} description="Publish only after details are confirmed." onClose={() => setIsActivityModalOpen(false)}>
          <form onSubmit={(event) => void saveActivity(event)} className="space-y-4">
            <label className="block text-sm font-semibold">Activity title<input required maxLength={200} value={activityForm.title} onChange={(event) => setActivityForm((current) => ({ ...current, title: event.target.value }))} className="mt-1 w-full rounded-lg border px-3 py-2.5 font-normal" /></label>
            <label className="block text-sm font-semibold">Description<textarea required maxLength={5000} rows={4} value={activityForm.description} onChange={(event) => setActivityForm((current) => ({ ...current, description: event.target.value }))} className="mt-1 w-full rounded-lg border px-3 py-2.5 font-normal" /></label>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block text-sm font-semibold">Activity date<input required type="date" value={activityForm.activityDate} onChange={(event) => setActivityForm((current) => ({ ...current, activityDate: event.target.value }))} className="mt-1 w-full rounded-lg border px-3 py-2.5 font-normal" /></label>
              <label className="block text-sm font-semibold">New-patient capacity<input required type="number" min={0} max={100000} value={activityForm.capacity} onChange={(event) => setActivityForm((current) => ({ ...current, capacity: Number(event.target.value) }))} className="mt-1 w-full rounded-lg border px-3 py-2.5 font-normal" /></label>
              <label className="block text-sm font-semibold">Assigned specialist<input maxLength={200} value={activityForm.assignedSpecialist ?? ""} onChange={(event) => setActivityForm((current) => ({ ...current, assignedSpecialist: event.target.value }))} className="mt-1 w-full rounded-lg border px-3 py-2.5 font-normal" /></label>
              <label className="block text-sm font-semibold">Publication<select value={activityForm.status} onChange={(event) => setActivityForm((current) => ({ ...current, status: event.target.value as ActivityForm["status"] }))} className="mt-1 w-full rounded-lg border bg-white px-3 py-2.5 font-normal"><option value="draft">Draft / unpublished</option><option value="published">Published</option></select></label>
              <label className="block text-sm font-semibold">Registration opens<input type="datetime-local" value={activityForm.registrationOpensAt} onChange={(event) => setActivityForm((current) => ({ ...current, registrationOpensAt: event.target.value }))} className="mt-1 w-full rounded-lg border px-3 py-2.5 font-normal" /></label>
              <label className="block text-sm font-semibold">Registration closes<input type="datetime-local" value={activityForm.registrationClosesAt} onChange={(event) => setActivityForm((current) => ({ ...current, registrationClosesAt: event.target.value }))} className="mt-1 w-full rounded-lg border px-3 py-2.5 font-normal" /></label>
            </div>
            <div className="space-y-2 rounded-lg bg-slate-50 p-4 text-sm">
              <label className="flex items-start gap-2"><input type="checkbox" checked={activityForm.registrationOpen} onChange={(event) => setActivityForm((current) => ({ ...current, registrationOpen: event.target.checked }))} className="mt-1" /><span>Registration is open (still subject to date limits and available capacity)</span></label>
              <label className="flex items-start gap-2"><input type="checkbox" checked={activityForm.includeFollowUpsInCapacity} onChange={(event) => setActivityForm((current) => ({ ...current, includeFollowUpsInCapacity: event.target.checked }))} className="mt-1" /><span>Count hospital-managed follow-up patients toward this capacity</span></label>
              <label className="flex items-start gap-2"><input type="checkbox" checked={activityForm.queueManagementEnabled} onChange={(event) => setActivityForm((current) => ({ ...current, queueManagementEnabled: event.target.checked }))} className="mt-1" /><span>Enable queue-number management</span></label>
            </div>
            <div className="flex justify-end gap-2 border-t pt-4"><button type="button" onClick={() => setIsActivityModalOpen(false)} className="rounded-lg border px-4 py-2 text-sm font-semibold">Cancel</button><button type="submit" disabled={isSaving} className="rounded-lg bg-violet-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{isSaving ? "Saving..." : "Save activity"}</button></div>
          </form>
      </AdminModal>

      <AdminModal open={isFollowUpModalOpen && Boolean(selectedActivity)} closeOnOutsideClick={false} title="Add follow-up patient" description={selectedActivity?.title} onClose={() => setIsFollowUpModalOpen(false)}>
          <form onSubmit={(event) => void handleAddFollowUp(event)} className="space-y-3">
            <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs leading-5 text-amber-950">Use this only after checking existing hospital records. This internal record is not a new online registration.</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block text-sm font-semibold">Last name<input required maxLength={100} autoComplete="family-name" value={patientForm.lastName} onChange={(event) => setPatientForm((current) => ({ ...current, lastName: event.target.value }))} className="mt-1 w-full rounded-lg border px-3 py-2 font-normal" /></label>
              <label className="block text-sm font-semibold">First name<input required maxLength={100} autoComplete="given-name" value={patientForm.firstName} onChange={(event) => setPatientForm((current) => ({ ...current, firstName: event.target.value }))} className="mt-1 w-full rounded-lg border px-3 py-2 font-normal" /></label>
              <label className="block text-sm font-semibold">Middle name (optional)<input maxLength={100} autoComplete="additional-name" value={patientForm.middleName} onChange={(event) => setPatientForm((current) => ({ ...current, middleName: event.target.value }))} className="mt-1 w-full rounded-lg border px-3 py-2 font-normal" /></label>
              <label className="block text-sm font-semibold">Name extension (optional, e.g. Jr., III)<input maxLength={20} autoComplete="honorific-suffix" value={patientForm.nameExtension} onChange={(event) => setPatientForm((current) => ({ ...current, nameExtension: event.target.value }))} className="mt-1 w-full rounded-lg border px-3 py-2 font-normal" /></label>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block text-sm font-semibold">Date of birth<input required type="date" max={new Date().toISOString().slice(0, 10)} value={patientForm.dateOfBirth} onChange={(event) => setPatientForm((current) => ({ ...current, dateOfBirth: event.target.value }))} className="mt-1 w-full rounded-lg border px-3 py-2 font-normal" /></label>
              <label className="block text-sm font-semibold">Sex<select required value={patientForm.sex} onChange={(event) => setPatientForm((current) => ({ ...current, sex: event.target.value as PatientForm["sex"] }))} className="mt-1 w-full rounded-lg border bg-white px-3 py-2 font-normal"><option value="">Select</option><option value="female">Female</option><option value="male">Male</option><option value="intersex">Intersex</option><option value="prefer_not_to_say">Prefer not to say</option></select></label>
            </div>
            <label className="block text-sm font-semibold">Complete address<textarea required maxLength={500} value={patientForm.address} onChange={(event) => setPatientForm((current) => ({ ...current, address: event.target.value }))} className="mt-1 w-full rounded-lg border px-3 py-2 font-normal" /></label>
            <label className="block text-sm font-semibold">Contact number<input required type="tel" maxLength={30} value={patientForm.contactNumber} onChange={(event) => setPatientForm((current) => ({ ...current, contactNumber: event.target.value }))} className="mt-1 w-full rounded-lg border px-3 py-2 font-normal" /></label>
            <label className="block text-sm font-semibold">Email (optional)<input type="email" maxLength={254} value={patientForm.email} onChange={(event) => setPatientForm((current) => ({ ...current, email: event.target.value }))} className="mt-1 w-full rounded-lg border px-3 py-2 font-normal" /></label>
            <label className="flex items-start gap-2 text-xs"><input type="checkbox" disabled={!patientForm.email.trim()} checked={patientForm.emailConsent} onChange={(event) => setPatientForm((current) => ({ ...current, emailConsent: event.target.checked }))} className="mt-0.5" /><span>Patient consented to email notifications.</span></label>
            <label className="block text-sm font-semibold">Reason / relevant concern (optional)<textarea maxLength={1000} value={patientForm.medicalConcern} onChange={(event) => setPatientForm((current) => ({ ...current, medicalConcern: event.target.value }))} className="mt-1 w-full rounded-lg border px-3 py-2 font-normal" /></label>
            <button type="submit" disabled={isSaving} className="rounded-lg bg-violet-700 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{isSaving ? "Saving..." : "Add patient"}</button>
          </form>
      </AdminModal>

      <AdminModal open={Boolean(declining)} closeOnOutsideClick={false} title="Decline registration" description={declining ? `Patient: ${declining.fullName}. Declining does not consume a slot.` : undefined} onClose={() => setDeclining(null)}>
          <form onSubmit={(event) => void handleDecline(event)} className="space-y-4">
            <label className="block text-sm font-semibold">Reason<select required value={declineReason} onChange={(event) => setDeclineReason(event.target.value as typeof declineReason)} className="mt-1 w-full rounded-lg border bg-white px-3 py-2.5 font-normal">{declineReasons.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
            <label className="block text-sm font-semibold">Additional administrative remarks (optional)<textarea maxLength={1000} value={declineRemarks} onChange={(event) => setDeclineRemarks(event.target.value)} className="mt-1 w-full rounded-lg border px-3 py-2.5 font-normal" /></label>
            <div className="flex justify-end gap-2"><button type="button" onClick={() => setDeclining(null)} className="rounded-lg border px-4 py-2 text-sm">Cancel</button><button type="submit" disabled={isSaving} className="rounded-lg bg-red-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{isSaving ? "Saving..." : "Decline"}</button></div>
          </form>
      </AdminModal>
    </AdminShell>
  );
}
