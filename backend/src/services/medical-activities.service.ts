import { AppError } from "../utils/AppError";
import { env } from "../config/env";
import {
  createMedicalReference,
  createMedicalSearchToken,
  decryptMedicalValue,
  encryptMedicalValue,
  hashMedicalReference,
} from "../utils/medical-data-crypto";
import { supabase } from "../config/supabase";
import type {
  ActivityInput,
  DeclineRegistrationInput,
  FollowUpParticipantInput,
  RegistrationInput,
  RegistrationListQuery,
} from "../validation/medical-activities.schema";
import { sendMedicalActivityEmail } from "./medical-activity-email.service";

type ActivityRow = {
  id: string;
  title: string;
  description: string;
  assigned_specialist: string | null;
  activity_date: string;
  capacity: number;
  status: "draft" | "published";
  registration_open: boolean;
  registration_opens_at: string | null;
  registration_closes_at: string | null;
  include_follow_ups_in_capacity: boolean;
  queue_management_enabled: boolean;
  created_by: string | null;
  updated_by: string | null;
  created_at: string;
  updated_at: string;
};

function sameDateTime(left: string | null, right: string | null): boolean {
  if (left === null || right === null) return left === right;
  return new Date(left).getTime() === new Date(right).getTime();
}

type RegistrationRow = {
  id: string;
  activity_id: string;
  participant_type: "new_online" | "hospital_follow_up";
  status: "pending_verification" | "approved" | "declined" | "cancelled";
  reference_hash: string | null;
  reference_ciphertext: string | null;
  full_name_ciphertext: string | null;
  first_name_ciphertext: string | null;
  middle_name_ciphertext: string | null;
  last_name_ciphertext: string | null;
  name_extension_ciphertext: string | null;
  date_of_birth_ciphertext: string;
  sex_ciphertext: string;
  address_ciphertext: string;
  contact_number_ciphertext: string;
  email_ciphertext: string | null;
  email_consent: boolean;
  reason_ciphertext: string | null;
  medical_concern_ciphertext: string | null;
  search_tokens: string[];
  duplicate_fingerprint: string | null;
  duplicate_tokens: string[];
  eligibility_confirmed: boolean;
  privacy_acknowledged: boolean;
  decline_reason: string | null;
  administrative_remarks: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  added_by: string | null;
  attendance_status: "not_marked" | "arrived" | "attended" | "absent";
  attendance_at: string | null;
  queue_number: number | null;
  expires_at: string;
  created_at: string;
  updated_at: string;
};

type RegistrationStatus = "registration_open" | "fully_booked" | "registration_closed" | "upcoming" | "temporarily_unavailable";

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
  registrationStatus: RegistrationStatus;
};

export type MedicalRegistration = {
  id: string;
  activityId: string;
  participantType: RegistrationRow["participant_type"];
  status: RegistrationRow["status"];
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
  attendanceStatus: RegistrationRow["attendance_status"];
  attendanceAt: string | null;
  queueNumber: number | null;
  createdAt: string;
};

const ACTIVITY_COLUMNS = "id, title, description, assigned_specialist, activity_date, capacity, status, registration_open, registration_opens_at, registration_closes_at, include_follow_ups_in_capacity, queue_management_enabled, created_by, updated_by, created_at, updated_at";
const REGISTRATION_COLUMNS = "id, activity_id, participant_type, status, reference_hash, reference_ciphertext, full_name_ciphertext, first_name_ciphertext, middle_name_ciphertext, last_name_ciphertext, name_extension_ciphertext, date_of_birth_ciphertext, sex_ciphertext, address_ciphertext, contact_number_ciphertext, email_ciphertext, email_consent, reason_ciphertext, medical_concern_ciphertext, search_tokens, duplicate_fingerprint, duplicate_tokens, eligibility_confirmed, privacy_acknowledged, decline_reason, administrative_remarks, reviewed_by, reviewed_at, added_by, attendance_status, attendance_at, queue_number, expires_at, created_at, updated_at";
const REGISTRATION_BATCH_SIZE = 1000;

function dbFailure(message: string, error: { message: string; code?: string }, code: string): never {
  if (error.code === "P0002") throw new AppError(404, "Registration not found.", "REGISTRATION_NOT_FOUND");
  if (error.code === "P0001") throw new AppError(409, "This registration has already been reviewed.", "REGISTRATION_ALREADY_REVIEWED");
  if (error.code === "23514") throw new AppError(409, error.message.includes("capacity") ? "Activity capacity is full." : "The requested change conflicts with confirmed registrations.", "ACTIVITY_CAPACITY_CONFLICT");
  throw new Error(`${message}: ${error.message}`);
}

function parseActivity(row: ActivityRow, counts: Map<string, { approved: number; pending: number }>): MedicalActivity {
  const count = counts.get(row.id) ?? { approved: 0, pending: 0 };
  const remainingSlots = Math.max(0, row.capacity - count.approved);
  const now = Date.now();
  const opensAt = row.registration_opens_at ? new Date(row.registration_opens_at).getTime() : null;
  const closesAt = row.registration_closes_at ? new Date(row.registration_closes_at).getTime() : null;
  const activityEnd = new Date(`${row.activity_date}T23:59:59+08:00`).getTime();
  let registrationStatus: RegistrationStatus;
  if (!env.medicalDataEncryptionKey) registrationStatus = "temporarily_unavailable";
  else if (!row.registration_open || activityEnd < now || (closesAt !== null && closesAt < now)) registrationStatus = "registration_closed";
  else if (opensAt !== null && opensAt > now) registrationStatus = "upcoming";
  else if (remainingSlots === 0) registrationStatus = "fully_booked";
  else registrationStatus = "registration_open";

  return {
    id: row.id,
    title: row.title,
    description: row.description,
    assignedSpecialist: row.assigned_specialist,
    activityDate: row.activity_date,
    capacity: row.capacity,
    status: row.status,
    registrationOpen: row.registration_open,
    registrationOpensAt: row.registration_opens_at,
    registrationClosesAt: row.registration_closes_at,
    includeFollowUpsInCapacity: row.include_follow_ups_in_capacity,
    queueManagementEnabled: row.queue_management_enabled,
    createdBy: row.created_by,
    updatedBy: row.updated_by,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    approvedRegistrations: count.approved,
    pendingRegistrations: count.pending,
    remainingSlots,
    registrationStatus,
  };
}

function calculateAge(dateOfBirth: string): number {
  const birth = new Date(`${dateOfBirth}T00:00:00.000Z`);
  const today = new Date();
  let age = today.getUTCFullYear() - birth.getUTCFullYear();
  const monthDifference = today.getUTCMonth() - birth.getUTCMonth();
  if (monthDifference < 0 || (monthDifference === 0 && today.getUTCDate() < birth.getUTCDate())) age -= 1;
  return age;
}

function registrationNameTokens(name: string): string[] {
  return [...new Set(name.normalize("NFKC").toLocaleLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [])]
    .filter((token) => token.length > 1)
    .map(createMedicalSearchToken);
}

function formatPatientName(input: Pick<RegistrationInput, "firstName" | "middleName" | "lastName" | "nameExtension">): string {
  return [input.firstName, input.middleName, input.lastName, input.nameExtension]
    .map((part) => part?.trim())
    .filter((part): part is string => Boolean(part))
    .join(" ");
}

function duplicateFingerprints(activityId: string, name: string, dob: string, contactNumber: string) {
  const normalizedName = name.normalize("NFKC").trim().replace(/\s+/g, " ").toLocaleLowerCase();
  const normalizedContact = contactNumber.replace(/\D/g, "");
  const tokens = [
    `${activityId}|name|${normalizedName}`,
    `${activityId}|name-dob|${normalizedName}|${dob}`,
    `${activityId}|contact|${normalizedContact}`,
    `${activityId}|exact|${normalizedName}|${dob}|${normalizedContact}`,
  ].map(createMedicalSearchToken);
  return { fingerprint: tokens[3], tokens };
}

async function hasActiveExactDuplicate(activityId: string, fingerprint: string): Promise<boolean> {
  const { data, error } = await supabase.from("medical_activity_registrations")
    .select("id")
    .eq("activity_id", activityId)
    .eq("duplicate_fingerprint", fingerprint)
    .in("status", ["pending_verification", "approved"])
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(`Failed to check for duplicate registration: ${error.message}`);
  return Boolean(data);
}

async function ensureNoActiveExactDuplicate(activityId: string, fingerprint: string): Promise<void> {
  if (await hasActiveExactDuplicate(activityId, fingerprint)) {
    throw new AppError(409, "You already have an active registration for this activity. Use your existing reference to check its status.", "DUPLICATE_MEDICAL_ACTIVITY_REGISTRATION");
  }
}

function mapRegistration(row: RegistrationRow, possibleDuplicate: boolean): MedicalRegistration {
  const dateOfBirth = decryptMedicalValue(row.date_of_birth_ciphertext) ?? "";
  const firstName = decryptMedicalValue(row.first_name_ciphertext);
  const middleName = decryptMedicalValue(row.middle_name_ciphertext);
  const lastName = decryptMedicalValue(row.last_name_ciphertext);
  const nameExtension = decryptMedicalValue(row.name_extension_ciphertext);
  const storedFullName = decryptMedicalValue(row.full_name_ciphertext) ?? "";
  return {
    id: row.id,
    activityId: row.activity_id,
    participantType: row.participant_type,
    status: row.status,
    reference: decryptMedicalValue(row.reference_ciphertext),
    fullName: firstName && lastName
      ? [firstName, middleName, lastName, nameExtension].filter(Boolean).join(" ")
      : storedFullName,
    firstName,
    middleName,
    lastName,
    nameExtension,
    dateOfBirth,
    age: calculateAge(dateOfBirth),
    sex: decryptMedicalValue(row.sex_ciphertext) ?? "",
    address: decryptMedicalValue(row.address_ciphertext) ?? "",
    contactNumber: decryptMedicalValue(row.contact_number_ciphertext) ?? "",
    email: row.email_consent ? decryptMedicalValue(row.email_ciphertext) : null,
    emailConsent: row.email_consent,
    reason: decryptMedicalValue(row.reason_ciphertext),
    medicalConcern: decryptMedicalValue(row.medical_concern_ciphertext),
    possibleDuplicate,
    declineReason: row.decline_reason,
    administrativeRemarks: row.administrative_remarks,
    reviewedBy: row.reviewed_by,
    reviewedAt: row.reviewed_at,
    addedBy: row.added_by,
    attendanceStatus: row.attendance_status,
    attendanceAt: row.attendance_at,
    queueNumber: row.queue_number,
    createdAt: row.created_at,
  };
}

function requireMedicalDataStorage(): void {
  if (!env.medicalDataEncryptionKey) {
    throw new AppError(503, "Patient record storage is not configured.", "MEDICAL_DATA_STORAGE_UNAVAILABLE");
  }
}

async function loadActivityCounts(activities: ActivityRow[]) {
  if (activities.length === 0) return new Map<string, { approved: number; pending: number }>();
  const activityIds = activities.map((activity) => activity.id);
  const includeFollowUps = new Map(activities.map((activity) => [activity.id, activity.include_follow_ups_in_capacity]));
  const counts = new Map<string, { approved: number; pending: number }>();
  const expiresAfter = new Date().toISOString();
  for (let offset = 0; ; ) {
    const { data, error } = await supabase.from("medical_activity_registrations")
      .select("id, created_at, activity_id, participant_type, status")
      .in("activity_id", activityIds)
      .gt("expires_at", expiresAfter)
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .range(offset, offset + REGISTRATION_BATCH_SIZE - 1);
    if (error) throw new Error(`Failed to load medical activity registration counts: ${error.message}`);
    const page = data ?? [];
    if (page.length === 0) break;
    for (const row of page) {
      const count = counts.get(row.activity_id) ?? { approved: 0, pending: 0 };
      if (row.status === "approved" && (row.participant_type === "new_online" || includeFollowUps.get(row.activity_id))) count.approved += 1;
      if (row.status === "pending_verification") count.pending += 1;
      counts.set(row.activity_id, count);
    }
    offset += page.length;
  }
  return counts;
}

async function listActivities(publicOnly: boolean): Promise<MedicalActivity[]> {
  let query = supabase.from("medical_activities").select(ACTIVITY_COLUMNS);
  if (publicOnly) query = query.eq("status", "published");
  const { data, error } = await query.order("activity_date", { ascending: true });
  if (error) throw new Error(`Failed to load medical activities: ${error.message}`);
  const rows = (data ?? []) as ActivityRow[];
  const counts = await loadActivityCounts(rows);
  return rows.map((row) => parseActivity(row, counts));
}

export async function listPublicMedicalActivities(): Promise<MedicalActivity[]> {
  return listActivities(true);
}

export async function getPublicMedicalActivity(id: string): Promise<MedicalActivity> {
  const { data, error } = await supabase.from("medical_activities").select(ACTIVITY_COLUMNS)
    .eq("id", id).eq("status", "published").maybeSingle();
  if (error) throw new Error(`Failed to load medical activity: ${error.message}`);
  if (!data) throw new AppError(404, "Medical activity not found.", "MEDICAL_ACTIVITY_NOT_FOUND");
  const row = data as ActivityRow;
  const counts = await loadActivityCounts([row]);
  return parseActivity(row, counts);
}

export async function listAdminMedicalActivities(): Promise<MedicalActivity[]> {
  return listActivities(false);
}

export async function createMedicalActivity(input: ActivityInput, actorId: string): Promise<MedicalActivity> {
  const payload = {
    title: input.title,
    description: input.description,
    assigned_specialist: input.assignedSpecialist || null,
    activity_date: input.activityDate,
    capacity: input.capacity,
    status: input.status,
    registration_open: input.registrationOpen,
    registration_opens_at: input.registrationOpensAt || null,
    registration_closes_at: input.registrationClosesAt || null,
    include_follow_ups_in_capacity: input.includeFollowUpsInCapacity,
    queue_management_enabled: input.queueManagementEnabled,
    created_by: actorId,
    updated_by: actorId,
  };
  const { data, error } = await supabase.from("medical_activities").insert(payload).select(ACTIVITY_COLUMNS).single();
  if (error) throw new Error(`Failed to create medical activity: ${error.message}`);
  return parseActivity(data as ActivityRow, new Map());
}

export async function deleteMedicalActivity(id: string): Promise<void> {
  const { data, error } = await supabase.from("medical_activities")
    .delete().eq("id", id).select("id").maybeSingle();
  if (error?.code === "23503") {
    throw new AppError(409, "Apply database migration 0077 before deleting an activity that has registrations.", "ACTIVITY_DELETE_MIGRATION_REQUIRED");
  }
  if (error) throw new Error(`Failed to delete medical activity: ${error.message}`);
  if (!data) throw new AppError(404, "Medical activity not found.", "MEDICAL_ACTIVITY_NOT_FOUND");
}

export async function updateMedicalActivity(
  id: string,
  input: ActivityInput,
  actorId: string,
): Promise<{
  activity: MedicalActivity;
  emailNotifications: { accepted: number; notSent: number; recipientLookupFailed: boolean } | null;
}> {
  const { data: previousData, error: previousError } = await supabase.from("medical_activities")
    .select(ACTIVITY_COLUMNS).eq("id", id).maybeSingle();
  if (previousError) throw new Error(`Failed to load medical activity before update: ${previousError.message}`);
  if (!previousData) throw new AppError(404, "Medical activity not found.", "MEDICAL_ACTIVITY_NOT_FOUND");
  const previous = previousData as ActivityRow;
  const detailsChanged = previous.title !== input.title
    || previous.description !== input.description
    || previous.assigned_specialist !== (input.assignedSpecialist || null)
    || previous.activity_date !== input.activityDate
    || previous.capacity !== input.capacity
    || previous.status !== input.status
    || previous.registration_open !== input.registrationOpen
    || !sameDateTime(previous.registration_opens_at, input.registrationOpensAt || null)
    || !sameDateTime(previous.registration_closes_at, input.registrationClosesAt || null);
  const { data, error } = await supabase.from("medical_activities").update({
    title: input.title,
    description: input.description,
    assigned_specialist: input.assignedSpecialist || null,
    activity_date: input.activityDate,
    capacity: input.capacity,
    status: input.status,
    registration_open: input.registrationOpen,
    registration_opens_at: input.registrationOpensAt || null,
    registration_closes_at: input.registrationClosesAt || null,
    include_follow_ups_in_capacity: input.includeFollowUpsInCapacity,
    queue_management_enabled: input.queueManagementEnabled,
    updated_by: actorId,
    updated_at: new Date().toISOString(),
  }).eq("id", id).select(ACTIVITY_COLUMNS).maybeSingle();
  if (error) {
    if (error.code === "23514") throw new AppError(409, "Capacity cannot be lower than the number of confirmed registrations.", "ACTIVITY_CAPACITY_CONFLICT");
    throw new Error(`Failed to update medical activity: ${error.message}`);
  }
  if (!data) throw new AppError(404, "Medical activity not found.", "MEDICAL_ACTIVITY_NOT_FOUND");
  const row = data as ActivityRow;
  const counts = await loadActivityCounts([row]);
  const activity = parseActivity(row, counts);
  const emailNotifications = detailsChanged ? await notifyActivityRegistrants(id, activity) : null;
  return { activity, emailNotifications };
}

async function loadMedicalActivitySummaryRegistrations() {
  const registrations: Array<{ status: string; participant_type: string }> = [];
  const expiresAfter = new Date().toISOString();
  for (let offset = 0; ; ) {
    const { data, error } = await supabase.from("medical_activity_registrations")
      .select("id, created_at, status, participant_type")
      .gt("expires_at", expiresAfter)
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .range(offset, offset + REGISTRATION_BATCH_SIZE - 1);
    if (error) throw new Error(`Failed to load medical activity summary: ${error.message}`);
    const page = data ?? [];
    if (page.length === 0) break;
    registrations.push(...page);
    offset += page.length;
  }
  return registrations;
}

export async function getMedicalActivitySummary() {
  const [activities, registrations] = await Promise.all([
    listAdminMedicalActivities(),
    loadMedicalActivitySummaryRegistrations(),
  ]);
  return {
    totalActiveActivities: activities.filter((activity) => activity.status === "published").length,
    totalRegistrations: registrations.length,
    pendingRegistrations: registrations.filter((item) => item.status === "pending_verification").length,
    approvedRegistrations: registrations.filter((item) => item.status === "approved").length,
    declinedRegistrations: registrations.filter((item) => item.status === "declined").length,
    remainingSlots: activities.reduce((total, activity) => total + activity.remainingSlots, 0),
  };
}

export async function createPublicMedicalRegistration(activityId: string, input: RegistrationInput) {
  requireMedicalDataStorage();
  const activity = await getPublicMedicalActivity(activityId);
  if (activity.registrationStatus !== "registration_open") {
    throw new AppError(409, "Registration is not currently available for this activity.", "MEDICAL_ACTIVITY_REGISTRATION_CLOSED");
  }

  const reference = createMedicalReference();
  const fullName = formatPatientName(input);
  const duplicates = duplicateFingerprints(activityId, fullName, input.dateOfBirth, input.contactNumber);
  await ensureNoActiveExactDuplicate(activityId, duplicates.fingerprint);
  const row = {
    activity_id: activityId,
    participant_type: "new_online",
    status: "pending_verification",
    reference_hash: hashMedicalReference(reference),
    reference_ciphertext: encryptMedicalValue(reference),
    first_name_ciphertext: encryptMedicalValue(input.firstName),
    middle_name_ciphertext: input.middleName ? encryptMedicalValue(input.middleName) : null,
    last_name_ciphertext: encryptMedicalValue(input.lastName),
    name_extension_ciphertext: input.nameExtension ? encryptMedicalValue(input.nameExtension) : null,
    date_of_birth_ciphertext: encryptMedicalValue(input.dateOfBirth),
    sex_ciphertext: encryptMedicalValue(input.sex),
    address_ciphertext: encryptMedicalValue(input.address),
    contact_number_ciphertext: encryptMedicalValue(input.contactNumber),
    email_ciphertext: input.email && input.emailConsent ? encryptMedicalValue(input.email) : null,
    email_consent: Boolean(input.email && input.emailConsent),
    reason_ciphertext: input.reason ? encryptMedicalValue(input.reason) : null,
    medical_concern_ciphertext: input.medicalConcern ? encryptMedicalValue(input.medicalConcern) : null,
    search_tokens: registrationNameTokens(fullName),
    duplicate_fingerprint: duplicates.fingerprint,
    duplicate_tokens: duplicates.tokens,
    eligibility_confirmed: true,
    privacy_acknowledged: true,
  };
  const { data, error } = await supabase.from("medical_activity_registrations")
    .insert(row).select("created_at").single();
  if (error) {
    if (error.code === "23505") await ensureNoActiveExactDuplicate(activityId, duplicates.fingerprint);
    throw new Error(`Failed to submit medical activity registration: ${error.message}`);
  }

  const emailAccepted = row.email_consent
    ? await notifyParticipant(input.email!, reference, activity, "submitted")
    : null;
  return {
    reference,
    status: "pending_verification" as const,
    createdAt: data.created_at as string,
    emailNotification: emailAccepted === null ? "not_requested" as const : emailAccepted ? "accepted" as const : "not_sent" as const,
  };
}

export async function checkMedicalRegistrationStatus(reference: string) {
  requireMedicalDataStorage();
  const { data, error } = await supabase.from("medical_activity_registrations")
    .select("id, activity_id, status, decline_reason, administrative_remarks, created_at")
    .eq("reference_hash", hashMedicalReference(reference))
    .eq("participant_type", "new_online")
    .gt("expires_at", new Date().toISOString())
    .maybeSingle();
  if (error) throw new Error(`Failed to check medical registration status: ${error.message}`);
  if (!data) throw new AppError(404, "No registration was found for that reference number.", "MEDICAL_REGISTRATION_NOT_FOUND");
  const { data: activity, error: activityError } = await supabase.from("medical_activities")
    .select("title, activity_date").eq("id", data.activity_id).maybeSingle();
  if (activityError) throw new Error(`Failed to load medical activity details: ${activityError.message}`);
  return {
    status: data.status,
    activityTitle: activity?.title ?? "Medical activity",
    activityDate: activity?.activity_date ?? null,
    declineReason: data.decline_reason,
    submittedAt: data.created_at,
  };
}

async function searchRegistrationRows(query: RegistrationListQuery) {
  const activeAfter = new Date().toISOString();
  let referenceHash: string | null = null;
  let searchTokens: string[] | null = null;
  if (query.search) {
    if (/^CDH-[A-Z0-9_-]{20,}$/i.test(query.search)) {
      referenceHash = hashMedicalReference(query.search);
    } else {
      const tokens = registrationNameTokens(query.search);
      if (tokens.length) searchTokens = tokens;
    }
  }
  const rows: RegistrationRow[] = [];
  for (let offset = 0; ; ) {
    let builder = supabase.from("medical_activity_registrations").select(REGISTRATION_COLUMNS);
    if (query.activityId) builder = builder.eq("activity_id", query.activityId);
    if (query.status) builder = builder.eq("status", query.status);
    if (query.participantType) builder = builder.eq("participant_type", query.participantType);
    builder = builder.gt("expires_at", activeAfter);
    if (referenceHash) builder = builder.eq("reference_hash", referenceHash);
    else if (searchTokens) builder = builder.overlaps("search_tokens", searchTokens);
    const { data, error } = await builder
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .range(offset, offset + REGISTRATION_BATCH_SIZE - 1);
    if (error) throw new Error(`Failed to load medical activity registrations: ${error.message}`);
    const page = (data ?? []) as RegistrationRow[];
    if (page.length === 0) break;
    rows.push(...page);
    offset += page.length;
  }
  return rows;
}

export async function listMedicalRegistrations(query: RegistrationListQuery) {
  const rows = await searchRegistrationRows(query);
  const rowIdsByDuplicateToken = new Map<string, Set<string>>();
  for (const row of rows) {
    for (const token of row.duplicate_tokens ?? []) {
      const rowIds = rowIdsByDuplicateToken.get(token) ?? new Set<string>();
      rowIds.add(row.id);
      rowIdsByDuplicateToken.set(token, rowIds);
    }
  }
  const duplicateMatches = new Set<string>();
  if (rowIdsByDuplicateToken.size > 0) {
    const expiresAfter = new Date().toISOString();
    for (let offset = 0; ; ) {
      let duplicateQuery = supabase.from("medical_activity_registrations")
        .select("id, created_at, duplicate_tokens")
        .gt("expires_at", expiresAfter);
      if (query.activityId) duplicateQuery = duplicateQuery.eq("activity_id", query.activityId);
      const { data, error } = await duplicateQuery
        .order("created_at", { ascending: false })
        .order("id", { ascending: false })
        .range(offset, offset + REGISTRATION_BATCH_SIZE - 1);
      if (error) throw new Error(`Failed to check possible duplicate registrations: ${error.message}`);
      const candidates = data ?? [];
      if (candidates.length === 0) break;
      for (const candidate of candidates) {
        for (const token of candidate.duplicate_tokens ?? []) {
          for (const rowId of rowIdsByDuplicateToken.get(token) ?? []) {
            if (rowId === candidate.id) continue;
            duplicateMatches.add(rowId);
            duplicateMatches.add(candidate.id);
          }
        }
      }
      offset += candidates.length;
    }
  }
  return rows.map((row) => mapRegistration(row, duplicateMatches.has(row.id)));
}

export async function approveMedicalRegistration(id: string, actorId: string) {
  const { error } = await supabase.rpc("approve_medical_activity_registration", {
    p_registration_id: id,
    p_actor_id: actorId,
  });
  if (error) dbFailure("Failed to approve medical activity registration", error, "REGISTRATION_APPROVAL_FAILED");
  const registration = await getRegistrationById(id);
  const emailAccepted = registration.emailConsent && registration.email && registration.reference
    ? await notifyParticipant(registration.email, registration.reference, await getActivityIncludingDraft(registration.activityId), "approved")
    : null;
  return { registration, emailNotification: emailAccepted === null ? "not_requested" as const : emailAccepted ? "accepted" as const : "not_sent" as const };
}

export async function declineMedicalRegistration(id: string, input: DeclineRegistrationInput, actorId: string) {
  const { data, error } = await supabase.from("medical_activity_registrations").update({
    status: "declined",
    decline_reason: input.reason,
    administrative_remarks: input.remarks || null,
    reviewed_by: actorId,
    reviewed_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  }).eq("id", id).eq("status", "pending_verification").select("id").maybeSingle();
  if (error) throw new Error(`Failed to decline medical activity registration: ${error.message}`);
  if (!data) throw new AppError(409, "Registration not found or no longer pending.", "REGISTRATION_ALREADY_REVIEWED");
  const registration = await getRegistrationById(id);
  const activity = await getActivityIncludingDraft(registration.activityId);
  const emailAccepted = registration.emailConsent && registration.email && registration.reference
    ? await notifyParticipant(registration.email, registration.reference, activity, "declined")
    : null;
  return { registration, emailNotification: emailAccepted === null ? "not_requested" as const : emailAccepted ? "accepted" as const : "not_sent" as const };
}

export async function cancelMedicalRegistration(id: string, remarks: string, actorId: string) {
  const { data, error } = await supabase.from("medical_activity_registrations").update({
    status: "cancelled",
    administrative_remarks: remarks || null,
    reviewed_by: actorId,
    reviewed_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  }).eq("id", id).eq("status", "approved").select("id").maybeSingle();
  if (error) throw new Error(`Failed to cancel medical activity registration: ${error.message}`);
  if (!data) throw new AppError(409, "Only an approved registration can be cancelled.", "REGISTRATION_NOT_CANCELLABLE");
  const registration = await getRegistrationById(id);
  const activity = await getActivityIncludingDraft(registration.activityId);
  const emailAccepted = registration.emailConsent && registration.email && registration.reference
    ? await notifyParticipant(registration.email, registration.reference, activity, "cancelled")
    : null;
  return { registration, emailNotification: emailAccepted === null ? "not_requested" as const : emailAccepted ? "accepted" as const : "not_sent" as const };
}

async function getActivityIncludingDraft(id: string): Promise<MedicalActivity> {
  const { data, error } = await supabase.from("medical_activities").select(ACTIVITY_COLUMNS).eq("id", id).maybeSingle();
  if (error) throw new Error(`Failed to load medical activity: ${error.message}`);
  if (!data) throw new AppError(404, "Medical activity not found.", "MEDICAL_ACTIVITY_NOT_FOUND");
  const row = data as ActivityRow;
  const counts = await loadActivityCounts([row]);
  return parseActivity(row, counts);
}

async function getRegistrationById(id: string): Promise<MedicalRegistration> {
  const { data, error } = await supabase.from("medical_activity_registrations").select(REGISTRATION_COLUMNS).eq("id", id).maybeSingle();
  if (error) throw new Error(`Failed to load medical activity registration: ${error.message}`);
  if (!data) throw new AppError(404, "Registration not found.", "REGISTRATION_NOT_FOUND");
  const row = data as RegistrationRow;
  const { data: duplicates, error: duplicateError } = row.duplicate_tokens.length
    ? await supabase.from("medical_activity_registrations").select("id, duplicate_tokens").gt("expires_at", new Date().toISOString()).eq("activity_id", row.activity_id).overlaps("duplicate_tokens", row.duplicate_tokens)
    : { data: [], error: null };
  if (duplicateError) throw new Error(`Failed to check possible duplicate registration: ${duplicateError.message}`);
  return mapRegistration(row, Boolean(duplicates?.some((candidate) =>
    candidate.id !== row.id && row.duplicate_tokens.some((token) => candidate.duplicate_tokens.includes(token)),
  )));
}

export async function addFollowUpParticipant(input: FollowUpParticipantInput, actorId: string) {
  requireMedicalDataStorage();
  const { data: activity, error: activityError } = await supabase.from("medical_activities").select("id").eq("id", input.activityId).maybeSingle();
  if (activityError) throw new Error(`Failed to load medical activity: ${activityError.message}`);
  if (!activity) throw new AppError(404, "Medical activity not found.", "MEDICAL_ACTIVITY_NOT_FOUND");
  const fullName = formatPatientName(input);
  const duplicates = duplicateFingerprints(input.activityId, fullName, input.dateOfBirth, input.contactNumber);
  await ensureNoActiveExactDuplicate(input.activityId, duplicates.fingerprint);
  const { data, error } = await supabase.from("medical_activity_registrations").insert({
    activity_id: input.activityId,
    participant_type: "hospital_follow_up",
    status: "approved",
    first_name_ciphertext: encryptMedicalValue(input.firstName),
    middle_name_ciphertext: input.middleName ? encryptMedicalValue(input.middleName) : null,
    last_name_ciphertext: encryptMedicalValue(input.lastName),
    name_extension_ciphertext: input.nameExtension ? encryptMedicalValue(input.nameExtension) : null,
    date_of_birth_ciphertext: encryptMedicalValue(input.dateOfBirth),
    sex_ciphertext: encryptMedicalValue(input.sex),
    address_ciphertext: encryptMedicalValue(input.address),
    contact_number_ciphertext: encryptMedicalValue(input.contactNumber),
    email_ciphertext: input.email && input.emailConsent ? encryptMedicalValue(input.email) : null,
    email_consent: Boolean(input.email && input.emailConsent),
    reason_ciphertext: input.reason ? encryptMedicalValue(input.reason) : null,
    medical_concern_ciphertext: input.medicalConcern ? encryptMedicalValue(input.medicalConcern) : null,
    search_tokens: registrationNameTokens(fullName),
    duplicate_fingerprint: duplicates.fingerprint,
    duplicate_tokens: duplicates.tokens,
    eligibility_confirmed: false,
    privacy_acknowledged: true,
    added_by: actorId,
    reviewed_by: actorId,
    reviewed_at: new Date().toISOString(),
  }).select("id").single();
  if (error) {
    if (error.code === "23505") await ensureNoActiveExactDuplicate(input.activityId, duplicates.fingerprint);
    throw new Error(`Failed to add follow-up patient: ${error.message}`);
  }
  return getRegistrationById(data.id as string);
}

export async function updateMedicalRegistrationAttendance(
  id: string,
  input: { status: "arrived" | "attended" | "absent" | "not_marked"; queueNumber?: number | null },
  actorId: string,
) {
  const { data, error } = await supabase.from("medical_activity_registrations").update({
    attendance_status: input.status,
    attendance_at: input.status === "not_marked" ? null : new Date().toISOString(),
    queue_number: input.queueNumber ?? null,
    reviewed_by: actorId,
    updated_at: new Date().toISOString(),
  }).eq("id", id).eq("status", "approved").select("id").maybeSingle();
  if (error) throw new Error(`Failed to update attendance: ${error.message}`);
  if (!data) throw new AppError(404, "Confirmed registration not found.", "REGISTRATION_NOT_FOUND");
  return getRegistrationById(id);
}

export async function exportMedicalRegistrations(query: RegistrationListQuery): Promise<string> {
  const registrations = await listMedicalRegistrations(query);
  const headings = [
    "Reference", "Participant Type", "Status", "Last Name", "First Name", "Middle Name", "Extension",
    "Date of Birth", "Age", "Sex",
    "Address", "Contact Number", "Email", "Reason", "Medical Concern", "Attendance",
    "Queue Number", "Submitted At",
  ];
  const escapeCsv = (value: string | number | null) => {
    let text = String(value ?? "").replace(/[\r\n]+/g, " ");
    if (/^[=+\-@\t]/.test(text)) text = `'${text}`;
    text = text.replace(/"/g, '""');
    return `"${text}"`;
  };
  const rows = registrations.map((registration) => [
    registration.reference,
    registration.participantType,
    registration.status,
    registration.lastName,
    registration.firstName,
    registration.middleName,
    registration.nameExtension,
    registration.dateOfBirth,
    registration.age,
    registration.sex,
    registration.address,
    registration.contactNumber,
    registration.email,
    registration.reason,
    registration.medicalConcern,
    registration.attendanceStatus,
    registration.queueNumber,
    registration.createdAt,
  ].map(escapeCsv).join(","));
  return `\uFEFF${headings.map(escapeCsv).join(",")}\r\n${rows.join("\r\n")}`;
}

async function notifyParticipant(
  recipient: string,
  reference: string | null,
  activity: MedicalActivity,
  event: "submitted" | "approved" | "declined" | "cancelled" | "activity_updated",
): Promise<boolean> {
  try {
    await sendMedicalActivityEmail({
      recipient,
      reference,
      activityTitle: activity.title,
      activityDate: activity.activityDate,
      activityUrl: new URL(`/medical-activities/${encodeURIComponent(activity.id)}`, env.frontendUrl).toString(),
      event,
    });
    return true;
  } catch (error) {
    const errorCode = error && typeof error === "object" && "code" in error && typeof error.code === "string"
      ? error.code
      : error instanceof Error ? error.name : "UNKNOWN";
    console.error("[medical activity notification failed]", errorCode);
    return false;
  }
}

async function notifyActivityRegistrants(activityId: string, activity: MedicalActivity) {
  let accepted = 0;
  let notSent = 0;
  const pageSize = 100;
  const expiresAfter = new Date().toISOString();
  for (let offset = 0; ; ) {
    const { data, error } = await supabase.from("medical_activity_registrations")
      .select("id, created_at, email_ciphertext, email_consent, reference_ciphertext")
      .eq("activity_id", activityId)
      .eq("email_consent", true)
      .in("status", ["pending_verification", "approved"])
      .gt("expires_at", expiresAfter)
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .range(offset, offset + pageSize - 1);
    if (error) {
      console.error("[medical activity update notifications could not load recipients]", error.code ?? "UNKNOWN");
      return { accepted, notSent, recipientLookupFailed: true };
    }
    const recipients = data ?? [];
    if (recipients.length === 0) break;
    for (let index = 0; index < recipients.length; index += 10) {
      const batch = recipients.slice(index, index + 10);
      const results = await Promise.all(batch.map((recipient) =>
        notifyActivityRegistrant(recipient.email_ciphertext, recipient.reference_ciphertext, activity),
      ));
      accepted += results.filter(Boolean).length;
      notSent += results.filter((result) => !result).length;
    }
    offset += recipients.length;
  }
  return { accepted, notSent, recipientLookupFailed: false };
}

async function notifyActivityRegistrant(
  encryptedEmail: string | null,
  encryptedReference: string | null,
  activity: MedicalActivity,
): Promise<boolean> {
  try {
    const recipient = decryptMedicalValue(encryptedEmail);
    if (!recipient) return false;
    return await notifyParticipant(recipient, decryptMedicalValue(encryptedReference), activity, "activity_updated");
  } catch (error) {
    console.error("[medical activity notification could not decrypt recipient]", error instanceof Error ? error.name : "UNKNOWN");
    return false;
  }
}

export function getMedicalStorageStatus() {
  return { encryptionKeyConfigured: Boolean(env.medicalDataEncryptionKey) };
}
