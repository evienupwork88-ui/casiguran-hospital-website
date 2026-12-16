import assert from "node:assert/strict";
import { test } from "node:test";

process.env.SUPABASE_URL = "http://127.0.0.1:54321";
process.env.SUPABASE_SERVICE_ROLE_KEY = "test-service-role-key";
process.env.SESSION_SECRET = "test-session-secret";
process.env.MEDICAL_DATA_ENCRYPTION_KEY = Buffer.alloc(32, 7).toString("base64");
process.env.CONTACT_GMAIL_SMTP_USER = "";
process.env.CONTACT_GMAIL_SMTP_APP_PASSWORD = "";

const REGISTRATION_COUNT = 1205;
const MOCK_MAX_ROWS = 240;
const NOTIFICATION_COUNT = 161;
const MOCK_NOTIFICATION_MAX_ROWS = 40;
const ACTIVITY_ID = "10000000-0000-4000-8000-000000000001";
const PAGE_OFFSETS = [0, 240, 480, 720, 960, 1200, 1205];
const NOTIFICATION_PAGE_OFFSETS = [0, 40, 80, 120, 160, 161];

type MockRow = Record<string, unknown>;
const requestUrls: string[] = [];
type PagedRequest = {
  select: string;
  offset: number;
  order: string | null;
};
type RegistrationRequest = PagedRequest & {
  hasDuplicateTokenFilter: boolean;
  activityFilter: string | null;
  expiryFilter: string | null;
};

let registrationRows: MockRow[] = [];
let notificationRows: MockRow[] = [];
let activityRows: MockRow[] = [];
const registrationRequests: RegistrationRequest[] = [];
const notificationRequests: PagedRequest[] = [];

globalThis.fetch = async (input, init) => {
  const url = new URL(input instanceof Request ? input.url : input.toString());
  requestUrls.push(url.href);

  const table = url.pathname.split("/").pop();
  if (table === "medical_activities") {
    const activity = activityRows[0];
    const method = init?.method?.toUpperCase() ?? "GET";
    const data = method === "PATCH"
      ? { ...activity, title: "Updated Test Activity" }
      : url.searchParams.has("id") ? activity : activityRows;
    return new Response(JSON.stringify(data), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  }

  if (table !== "medical_activity_registrations") {
    return new Response("[]", {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  }

  const range = new Headers(init?.headers).get("range");
  const rangeBounds = range?.match(/^(\d+)-(\d+)$/);
  const offset = rangeBounds
    ? Number(rangeBounds[1])
    : Number(url.searchParams.get("offset") ?? 0);
  const requestedLimit = rangeBounds
    ? Number(rangeBounds[2]) - offset + 1
    : Number(url.searchParams.get("limit") ?? MOCK_MAX_ROWS);
  const order = url.searchParams.get("order");
  const select = url.searchParams.get("select") ?? "";
  const isNotificationRequest = select.includes("email_consent") && !select.includes("full_name_ciphertext");
  const sourceRows = isNotificationRequest ? notificationRows : registrationRows;
  const mockMaxRows = isNotificationRequest ? MOCK_NOTIFICATION_MAX_ROWS : MOCK_MAX_ROWS;
  const sortedRows = [...sourceRows].sort((left, right) => {
    const leftCreatedAt = String(left.created_at);
    const rightCreatedAt = String(right.created_at);
    if (leftCreatedAt !== rightCreatedAt) return rightCreatedAt.localeCompare(leftCreatedAt);
    return String(right.id).localeCompare(String(left.id));
  });
  const page = sortedRows.slice(offset, offset + Math.min(mockMaxRows, requestedLimit));
  if (isNotificationRequest) {
    notificationRequests.push({ select, offset, order });
  } else {
    registrationRequests.push({
      select,
      offset,
      order,
      hasDuplicateTokenFilter: url.searchParams.has("duplicate_tokens"),
      activityFilter: url.searchParams.get("activity_id"),
      expiryFilter: url.searchParams.get("expires_at"),
    });
  }

  return new Response(JSON.stringify(page), {
    status: rangeBounds ? 206 : 200,
    headers: {
      "content-type": "application/json",
      "content-range": page.length
        ? `${offset}-${offset + page.length - 1}/${sourceRows.length}`
        : `*/${sourceRows.length}`,
    },
  });
};

test("medical registration exports, duplicate matching, and summaries page every row safely", async () => {
  const { encryptMedicalValue } = await import("../src/utils/medical-data-crypto");
  const encrypted = {
    reference: encryptMedicalValue("CDH-FAKE-REFERENCE"),
    firstName: encryptMedicalValue("Sample"),
    lastName: encryptMedicalValue("Patient"),
    dateOfBirth: encryptMedicalValue("2000-01-01"),
    sex: encryptMedicalValue("prefer_not_to_say"),
    address: encryptMedicalValue("123 Test Street"),
    contactNumber: encryptMedicalValue("0000000000"),
  };
  const createdAt = "2026-01-01T00:00:00.000Z";
  registrationRows = Array.from({ length: REGISTRATION_COUNT }, (_, index) => {
    const id = `00000000-0000-4000-8000-${String(index + 1).padStart(12, "0")}`;
    return {
      id,
      activity_id: ACTIVITY_ID,
      participant_type: "new_online",
      status: index < 1200 ? "approved" : index < 1203 ? "pending_verification" : "declined",
      reference_hash: null,
      reference_ciphertext: encrypted.reference,
      full_name_ciphertext: null,
      first_name_ciphertext: encrypted.firstName,
      middle_name_ciphertext: null,
      last_name_ciphertext: encrypted.lastName,
      name_extension_ciphertext: null,
      date_of_birth_ciphertext: encrypted.dateOfBirth,
      sex_ciphertext: encrypted.sex,
      address_ciphertext: encrypted.address,
      contact_number_ciphertext: encrypted.contactNumber,
      email_ciphertext: null,
      email_consent: false,
      reason_ciphertext: null,
      medical_concern_ciphertext: null,
      search_tokens: [],
      duplicate_fingerprint: null,
      duplicate_tokens: [
        ...(index < 2 ? ["shared-duplicate-token"] : []),
        `unique-duplicate-token-${String(index).padStart(4, "0")}-${"x".repeat(40)}`,
      ],
      eligibility_confirmed: true,
      privacy_acknowledged: true,
      decline_reason: null,
      administrative_remarks: null,
      reviewed_by: null,
      reviewed_at: null,
      added_by: null,
      attendance_status: "not_marked",
      attendance_at: null,
      queue_number: null,
      expires_at: "2099-01-01T00:00:00.000Z",
      created_at: createdAt,
      updated_at: createdAt,
    };
  });
  activityRows = [{
    id: ACTIVITY_ID,
    title: "Test Activity",
    description: "Test description",
    assigned_specialist: null,
    activity_date: "2099-12-31",
    capacity: 1500,
    status: "published",
    registration_open: true,
    registration_opens_at: null,
    registration_closes_at: null,
    include_follow_ups_in_capacity: false,
    queue_management_enabled: false,
    created_by: null,
    updated_by: null,
    created_at: createdAt,
    updated_at: createdAt,
  }];
  const encryptedEmail = encryptMedicalValue("test-patient@example.invalid");
  notificationRows = Array.from({ length: NOTIFICATION_COUNT }, (_, index) => ({
    id: `00000000-0000-4000-8000-${String(index + 1).padStart(12, "0")}`,
    activity_id: ACTIVITY_ID,
    email_ciphertext: encryptedEmail,
    email_consent: true,
    reference_ciphertext: encrypted.reference,
    status: "approved",
    created_at: createdAt,
  }));

  const {
    exportMedicalRegistrations,
    getMedicalActivitySummary,
    listMedicalRegistrations,
    updateMedicalActivity,
  } = await import("../src/services/medical-activities.service");
  const query = { activityId: ACTIVITY_ID };
  const registrations = await listMedicalRegistrations(query);

  const oversizedUrls = requestUrls.filter((url) => Buffer.byteLength(url, "utf8") > 8192);
  assert.deepEqual(oversizedUrls, [], "No Supabase request URL may exceed 8 KB");
  assert.equal(registrations.length, REGISTRATION_COUNT);
  assert.deepEqual(
    registrations.filter((registration) => registration.possibleDuplicate).map((registration) => registration.id).sort(),
    [
      "00000000-0000-4000-8000-000000000001",
      "00000000-0000-4000-8000-000000000002",
    ],
  );

  const csv = await exportMedicalRegistrations(query);
  assert.equal(csv.split("\r\n").length - 1, REGISTRATION_COUNT);

  const summary = await getMedicalActivitySummary();
  assert.equal(summary.totalRegistrations, REGISTRATION_COUNT);
  assert.equal(summary.pendingRegistrations, 3);
  assert.equal(summary.approvedRegistrations, 1200);
  assert.equal(summary.declinedRegistrations, 2);
  assert.equal(summary.remainingSlots, 300);

  const originalConsoleError = console.error;
  console.error = () => undefined;
  let updateResult: Awaited<ReturnType<typeof updateMedicalActivity>>;
  try {
    updateResult = await updateMedicalActivity(ACTIVITY_ID, {
      title: "Updated Test Activity",
      description: "Test description",
      assignedSpecialist: "",
      activityDate: "2099-12-31",
      capacity: 1500,
      status: "published",
      registrationOpen: true,
      registrationOpensAt: null,
      registrationClosesAt: null,
      includeFollowUpsInCapacity: false,
      queueManagementEnabled: false,
    }, "fake-admin-id");
  } finally {
    console.error = originalConsoleError;
  }
  assert.deepEqual(updateResult.emailNotifications, {
    accepted: 0,
    notSent: NOTIFICATION_COUNT,
    recipientLookupFailed: false,
  });

  const searchRequests = registrationRequests.filter((request) => request.select.includes("full_name_ciphertext"));
  const duplicateRequests = registrationRequests.filter((request) =>
    request.select.includes("duplicate_tokens") && !request.select.includes("full_name_ciphertext"),
  );
  const activityCountRequests = registrationRequests.filter((request) =>
    request.select === "id,created_at,activity_id,participant_type,status",
  );
  const summaryRequests = registrationRequests.filter((request) =>
    request.select === "id,created_at,status,participant_type",
  );

  for (const [index, requestGroup] of [searchRequests, duplicateRequests, activityCountRequests, summaryRequests].entries()) {
    assert.ok(
      requestGroup.length > 0,
      `Expected registration query group ${index} to use paged reads; observed selects: ${[...new Set(registrationRequests.map((request) => request.select))].join(" | ")}`,
    );
    const offsets = requestGroup.map((request) => request.offset);
    assert.ok(
      PAGE_OFFSETS.every((offset) => offsets.includes(offset)),
      `Expected actual-row pagination offsets ${PAGE_OFFSETS.join(", ")}; received ${offsets.join(", ")}`,
    );
    assert.ok(requestGroup.every((request) => request.order === "created_at.desc,id.desc"));
  }

  assert.ok(duplicateRequests.every((request) => !request.hasDuplicateTokenFilter));
  assert.ok(duplicateRequests.every((request) => request.activityFilter === `eq.${ACTIVITY_ID}`));
  assert.ok(duplicateRequests.every((request) => request.expiryFilter?.startsWith("gt.")));

  assert.deepEqual(notificationRequests.map((request) => request.offset), NOTIFICATION_PAGE_OFFSETS);
  assert.ok(notificationRequests.every((request) => request.order === "created_at.desc,id.desc"));
  const finalOversizedUrls = requestUrls.filter((url) => Buffer.byteLength(url, "utf8") > 8192);
  assert.deepEqual(finalOversizedUrls, [], "No Supabase request URL may exceed 8 KB");
});
