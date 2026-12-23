import type { Request, Response } from "express";
import { AppError } from "../utils/AppError";
import {
  addFollowUpParticipant,
  approveMedicalRegistration,
  cancelMedicalRegistration,
  checkMedicalRegistrationStatus,
  createMedicalActivity,
  deleteMedicalActivity,
  createPublicMedicalRegistration,
  declineMedicalRegistration,
  exportMedicalRegistrations,
  getMedicalActivitySummary,
  getMedicalStorageStatus,
  getPublicMedicalActivity,
  listAdminMedicalActivities,
  listMedicalRegistrations,
  listPublicMedicalActivities,
  updateMedicalActivity,
  updateMedicalRegistrationAttendance,
} from "../services/medical-activities.service";
import type {
  ActivityInput,
  AttendanceInput,
  DeclineRegistrationInput,
  FollowUpParticipantInput,
  RegistrationInput,
  RegistrationRequestInput,
  RegistrationListQuery,
} from "../validation/medical-activities.schema";
import { cancelRegistrationSchema, registrationListQuerySchema } from "../validation/medical-activities.schema";

function paramId(req: Request, key = "id"): string {
  const value = Array.isArray(req.params[key]) ? req.params[key][0] : req.params[key];
  if (!value || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)) {
    throw new AppError(404, "Medical activity record not found.", "MEDICAL_ACTIVITY_RECORD_NOT_FOUND");
  }
  return value;
}

function actorId(req: Request): string {
  if (!req.user) throw new AppError(401, "Not authenticated.", "UNAUTHENTICATED");
  return req.user.id;
}

export async function listPublicActivities(_req: Request, res: Response) {
  res.status(200).json({ items: await listPublicMedicalActivities() });
}

export async function getPublicActivity(req: Request, res: Response) {
  res.status(200).json({ item: await getPublicMedicalActivity(paramId(req)) });
}

export async function submitPublicActivityRegistration(req: Request, res: Response) {
  const { turnstileToken, ...registration } = req.body as RegistrationRequestInput;
  void turnstileToken;
  const result = await createPublicMedicalRegistration(paramId(req, "activityId"), registration);
  res.status(201).json({ item: result });
}

export async function checkPublicActivityRegistration(req: Request, res: Response) {
  const result = await checkMedicalRegistrationStatus((req.body as { reference: string }).reference);
  res.status(200).json({ item: result });
}

export async function listAdminActivities(_req: Request, res: Response) {
  res.status(200).json({ items: await listAdminMedicalActivities() });
}

export async function getAdminActivitiesSummary(_req: Request, res: Response) {
  res.status(200).json({ summary: await getMedicalActivitySummary() });
}

export async function getAdminStorageStatus(_req: Request, res: Response) {
  res.status(200).json({ storage: getMedicalStorageStatus() });
}

export async function createAdminActivity(req: Request, res: Response) {
  res.status(201).json({ item: await createMedicalActivity(req.body as ActivityInput, actorId(req)) });
}

export async function deleteAdminActivity(req: Request, res: Response) {
  await deleteMedicalActivity(paramId(req));
  res.status(200).json({ success: true });
}

export async function updateAdminActivity(req: Request, res: Response) {
  const result = await updateMedicalActivity(paramId(req), req.body as ActivityInput, actorId(req));
  res.status(200).json({ item: result.activity, emailNotifications: result.emailNotifications });
}

export async function listAdminRegistrations(req: Request, res: Response) {
  res.status(200).json({ items: await listMedicalRegistrations(registrationListQuerySchema.parse(req.query) as RegistrationListQuery) });
}

export async function exportAdminRegistrations(req: Request, res: Response) {
  const csv = await exportMedicalRegistrations(registrationListQuerySchema.parse(req.query) as RegistrationListQuery);
  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", 'attachment; filename="medical-activity-registrations.csv"');
  res.setHeader("Cache-Control", "no-store");
  res.status(200).send(csv);
}

export async function approveAdminRegistration(req: Request, res: Response) {
  res.status(200).json({ item: await approveMedicalRegistration(paramId(req), actorId(req)) });
}

export async function declineAdminRegistration(req: Request, res: Response) {
  res.status(200).json({
    item: await declineMedicalRegistration(paramId(req), req.body as DeclineRegistrationInput, actorId(req)),
  });
}

export async function cancelAdminRegistration(req: Request, res: Response) {
  const { remarks = "" } = cancelRegistrationSchema.parse(req.body);
  res.status(200).json({ item: await cancelMedicalRegistration(paramId(req), remarks, actorId(req)) });
}

export async function addAdminFollowUpParticipant(req: Request, res: Response) {
  res.status(201).json({
    item: await addFollowUpParticipant(req.body as FollowUpParticipantInput, actorId(req)),
  });
}

export async function updateAdminAttendance(req: Request, res: Response) {
  res.status(200).json({
    item: await updateMedicalRegistrationAttendance(
      paramId(req),
      req.body as AttendanceInput,
      actorId(req),
    ),
  });
}
