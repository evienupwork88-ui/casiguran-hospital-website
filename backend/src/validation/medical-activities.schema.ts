import { z } from "zod";

const dateOnly = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Enter a valid date").refine((value) => {
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}, "Enter a valid date");
const birthDate = dateOnly.refine((value) => value <= new Date().toISOString().slice(0, 10), "Date of birth cannot be in the future");

export const activitySchema = z.object({
  title: z.string().trim().min(1).max(200),
  description: z.string().trim().min(1).max(5000),
  assignedSpecialist: z.string().trim().max(200).optional().or(z.literal("")),
  activityDate: dateOnly,
  capacity: z.number().int().min(0).max(100000),
  status: z.enum(["draft", "published"]),
  registrationOpen: z.boolean(),
  registrationOpensAt: z.string().datetime({ offset: true }).nullable().optional(),
  registrationClosesAt: z.string().datetime({ offset: true }).nullable().optional(),
  includeFollowUpsInCapacity: z.boolean().default(false),
  queueManagementEnabled: z.boolean().default(false),
}).refine((input) =>
  !input.registrationOpensAt || !input.registrationClosesAt
  || new Date(input.registrationClosesAt) > new Date(input.registrationOpensAt),
  { message: "Registration closing time must be after its opening time.", path: ["registrationClosesAt"] },
);

const patientNameSchema = {
  firstName: z.string().trim().min(1).max(100),
  middleName: z.string().trim().max(100).optional().or(z.literal("")),
  lastName: z.string().trim().min(1).max(100),
  nameExtension: z.string().trim().max(20).optional().or(z.literal("")),
};

export const registrationSchema = z.object({
  ...patientNameSchema,
  dateOfBirth: birthDate,
  sex: z.enum(["female", "male", "intersex", "prefer_not_to_say"]),
  address: z.string().trim().min(5).max(500),
  contactNumber: z.string().trim().max(30).refine((value) => value.replace(/\D/g, "").length >= 7 && value.replace(/\D/g, "").length <= 15, "Enter a valid contact number"),
  email: z.string().trim().email().max(254).optional().or(z.literal("")),
  emailConsent: z.boolean(),
  reason: z.string().trim().max(500).optional().or(z.literal("")),
  medicalConcern: z.string().trim().max(1000).optional().or(z.literal("")),
  eligibilityConfirmed: z.literal(true, { error: "Confirm that you are a new patient for this service." }),
  privacyAcknowledged: z.literal(true, { error: "Accept the privacy notice to continue." }),
  website: z.string().max(0).optional(),
  turnstileToken: z.string().max(2048).optional(),
}).refine((input) => !input.emailConsent || Boolean(input.email), {
  message: "Enter an email address if you want email notifications.",
  path: ["email"],
});

export const registrationStatusSchema = z.object({
  reference: z.string().trim().min(20).max(100),
});

export const registrationListQuerySchema = z.object({
  activityId: z.string().uuid().optional(),
  status: z.enum(["pending_verification", "approved", "declined", "cancelled"]).optional(),
  search: z.string().trim().max(200).optional(),
  participantType: z.enum(["new_online", "hospital_follow_up"]).optional(),
});

export const declineRegistrationSchema = z.object({
  reason: z.enum([
    "existing_patient",
    "duplicate_registration",
    "incomplete_information",
    "invalid_contact",
    "eligibility",
    "other",
  ]),
  remarks: z.string().trim().max(1000).optional().or(z.literal("")),
});

export const followUpParticipantSchema = z.object({
  activityId: z.string().uuid(),
  ...patientNameSchema,
  dateOfBirth: birthDate,
  sex: z.enum(["female", "male", "intersex", "prefer_not_to_say"]),
  address: z.string().trim().min(5).max(500),
  contactNumber: z.string().trim().max(30).refine((value) => value.replace(/\D/g, "").length >= 7 && value.replace(/\D/g, "").length <= 15, "Enter a valid contact number"),
  email: z.string().trim().email().max(254).optional().or(z.literal("")),
  emailConsent: z.boolean().default(false),
  reason: z.string().trim().max(500).optional().or(z.literal("")),
  medicalConcern: z.string().trim().max(1000).optional().or(z.literal("")),
});

export const attendanceSchema = z.object({
  status: z.enum(["arrived", "attended", "absent", "not_marked"]),
  queueNumber: z.number().int().positive().max(100000).nullable().optional(),
});

export const cancelRegistrationSchema = z.object({
  remarks: z.string().trim().max(1000).optional().or(z.literal("")),
});

export type ActivityInput = z.infer<typeof activitySchema>;
export type RegistrationRequestInput = z.infer<typeof registrationSchema>;
export type RegistrationInput = Omit<RegistrationRequestInput, "turnstileToken">;
export type RegistrationListQuery = z.infer<typeof registrationListQuerySchema>;
export type DeclineRegistrationInput = z.infer<typeof declineRegistrationSchema>;
export type FollowUpParticipantInput = z.infer<typeof followUpParticipantSchema>;
export type AttendanceInput = z.infer<typeof attendanceSchema>;
