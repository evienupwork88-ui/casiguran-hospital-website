import { ApiRequestError, getCsrfToken } from "./auth";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL ?? process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

export type MedicalActivityStatus = "registration_open" | "fully_booked" | "registration_closed" | "upcoming" | "temporarily_unavailable";
export type MedicalActivity = {
  id: string;
  title: string;
  description: string;
  assignedSpecialist: string | null;
  activityDate: string;
  capacity: number;
  status: "draft" | "published";
  registrationOpen: boolean;
  registrationOpensAt: string | null;
  registrationClosesAt: string | null;
  includeFollowUpsInCapacity: boolean;
  queueManagementEnabled: boolean;
  createdBy: string | null;
  updatedBy: string | null;
  createdAt: string;
  updatedAt: string;
  approvedRegistrations: number;
  pendingRegistrations: number;
  remainingSlots: number;
  registrationStatus: MedicalActivityStatus;
};

export type MedicalRegistration = {
  id: string;
  activityId: string;
  participantType: "new_online" | "hospital_follow_up";
  status: "pending_verification" | "approved" | "declined" | "cancelled";
  reference: string | null;
  fullName: string;
  firstName: string | null;
  middleName: string | null;
  lastName: string | null;
  nameExtension: string | null;
  dateOfBirth: string;
  age: number;
  sex: string;
  address: string;
  contactNumber: string;
  email: string | null;
  emailConsent: boolean;
  reason: string | null;
  medicalConcern: string | null;
  possibleDuplicate: boolean;
  declineReason: string | null;
  administrativeRemarks: string | null;
  reviewedBy: string | null;
  reviewedAt: string | null;
  addedBy: string | null;
  attendanceStatus: "not_marked" | "arrived" | "attended" | "absent";
  attendanceAt: string | null;
  queueNumber: number | null;
  createdAt: string;
};

export type ActivityInput = Pick<MedicalActivity,
  "title" | "description" | "assignedSpecialist" | "activityDate" | "capacity"
  | "status" | "registrationOpen" | "registrationOpensAt" | "registrationClosesAt"
  | "includeFollowUpsInCapacity" | "queueManagementEnabled"
>;

export type RegistrationInput = {
  firstName: string;
  middleName: string;
  lastName: string;
  nameExtension: string;
  dateOfBirth: string;
  sex: "female" | "male" | "intersex" | "prefer_not_to_say";
  address: string;
  contactNumber: string;
  email?: string;
  emailConsent: boolean;
  reason?: string;
  medicalConcern?: string;
  eligibilityConfirmed: true;
  privacyAcknowledged: true;
  website?: string;
  turnstileToken?: string;
};

async function parseJson<T>(response: Response): Promise<T> {
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new ApiRequestError(data?.error?.message ?? "Medical activities request failed.", response.status);
  return data as T;
}

function csrfHeaders(): Record<string, string> {
  const token = getCsrfToken();
  return { "Content-Type": "application/json", ...(token ? { "x-csrf-token": token } : {}) };
}

async function adminJson<T>(path: string, method: string, body?: unknown): Promise<T> {
  const response = await fetch(`${API_BASE_URL}/api/admin/medical-activities${path}`, {
    method,
    credentials: "include",
    cache: "no-store",
    headers: method === "GET" ? undefined : csrfHeaders(),
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  return parseJson<T>(response);
}

export async function getPublicMedicalActivities(): Promise<MedicalActivity[]> {
  const response = await fetch(`${API_BASE_URL}/api/public/medical-activities`, { cache: "no-store" });
  return (await parseJson<{ items: MedicalActivity[] }>(response)).items;
}

export async function getPublicMedicalActivity(id: string): Promise<MedicalActivity> {
  const response = await fetch(`${API_BASE_URL}/api/public/medical-activities/${encodeURIComponent(id)}`, { cache: "no-store" });
  return (await parseJson<{ item: MedicalActivity }>(response)).item;
}

export async function submitMedicalActivityRegistration(activityId: string, input: RegistrationInput) {
  const response = await fetch(`${API_BASE_URL}/api/public/medical-activities/${encodeURIComponent(activityId)}/registrations`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  return (await parseJson<{ item: { reference: string; status: string; emailNotification: "accepted" | "not_sent" | "not_requested" } }>(response)).item;
}

export async function checkMedicalRegistrationStatus(reference: string) {
  const response = await fetch(`${API_BASE_URL}/api/public/medical-activities/registrations/status`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ reference }),
  });
  return (await parseJson<{ item: {
    status: MedicalRegistration["status"];
    activityTitle: string;
    activityDate: string | null;
    declineReason: string | null;
    submittedAt: string;
  } }>(response)).item;
}

export async function getAdminMedicalActivities(): Promise<MedicalActivity[]> {
  return (await adminJson<{ items: MedicalActivity[] }>("/", "GET")).items;
}

export async function getAdminMedicalSummary() {
  return (await adminJson<{ summary: {
    totalActiveActivities: number;
    totalRegistrations: number;
    pendingRegistrations: number;
    approvedRegistrations: number;
    declinedRegistrations: number;
    remainingSlots: number;
  } }>("/summary", "GET")).summary;
}

export async function getMedicalStorageStatus() {
  return (await adminJson<{ storage: {
    encryptionKeyConfigured: boolean;
  } }>("/storage-status", "GET")).storage;
}

export async function saveMedicalActivity(input: ActivityInput, id?: string): Promise<{
  activity: MedicalActivity;
  emailNotifications: { accepted: number; notSent: number; recipientLookupFailed: boolean } | null;
}> {
  const result = await adminJson<{
    item: MedicalActivity;
    emailNotifications?: { accepted: number; notSent: number; recipientLookupFailed: boolean } | null;
  }>(id ? `/${encodeURIComponent(id)}` : "/", id ? "PUT" : "POST", input);
  return { activity: result.item, emailNotifications: result.emailNotifications ?? null };
}

export async function deleteMedicalActivity(id: string): Promise<void> {
  await adminJson<{ success: boolean }>(`/${encodeURIComponent(id)}`, "DELETE");
}

export async function getMedicalRegistrations(filters: {
  activityId?: string;
  status?: MedicalRegistration["status"] | "";
  search?: string;
  participantType?: MedicalRegistration["participantType"] | "";
}): Promise<MedicalRegistration[]> {
  const query = new URLSearchParams();
  Object.entries(filters).forEach(([key, value]) => { if (value) query.set(key, value); });
  return (await adminJson<{ items: MedicalRegistration[] }>(`/registrations?${query}`, "GET")).items;
}

export async function reviewMedicalRegistration(id: string, action: "approve" | "decline" | "cancel", body?: unknown) {
  return (await adminJson<{ item: { registration: MedicalRegistration; emailNotification: "accepted" | "not_sent" | "not_requested" } }>(
    `/registrations/${encodeURIComponent(id)}/${action}`, "POST", body ?? {},
  )).item;
}

export async function addMedicalFollowUp(input: {
  activityId: string;
  firstName: string;
  middleName: string;
  lastName: string;
  nameExtension: string;
  dateOfBirth: string;
  sex: RegistrationInput["sex"];
  address: string;
  contactNumber: string;
  email?: string;
  emailConsent: boolean;
  reason?: string;
  medicalConcern?: string;
}): Promise<MedicalRegistration> {
  return (await adminJson<{ item: MedicalRegistration }>("/registrations/follow-ups", "POST", input)).item;
}

export async function updateMedicalAttendance(
  id: string,
  status: MedicalRegistration["attendanceStatus"],
  queueNumber?: number | null,
): Promise<MedicalRegistration> {
  return (await adminJson<{ item: MedicalRegistration }>(`/registrations/${encodeURIComponent(id)}/attendance`, "PUT", { status, queueNumber })).item;
}

export async function downloadMedicalRegistrationsCsv(filters: {
  activityId?: string;
  status?: MedicalRegistration["status"] | "";
  search?: string;
  participantType?: MedicalRegistration["participantType"] | "";
}): Promise<Blob> {
  const query = new URLSearchParams();
  Object.entries(filters).forEach(([key, value]) => { if (value) query.set(key, value); });
  const response = await fetch(`${API_BASE_URL}/api/admin/medical-activities/registrations/export.csv?${query}`, {
    credentials: "include",
    cache: "no-store",
  });
  if (!response.ok) {
    const data = await response.json().catch(() => null);
    throw new Error(data?.error?.message ?? "Unable to export registrations.");
  }
  return response.blob();
}
