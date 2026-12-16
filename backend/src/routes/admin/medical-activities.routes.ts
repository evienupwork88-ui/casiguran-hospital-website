import { Router } from "express";
import {
  addAdminFollowUpParticipant,
  approveAdminRegistration,
  cancelAdminRegistration,
  createAdminActivity,
  deleteAdminActivity,
  declineAdminRegistration,
  exportAdminRegistrations,
  getAdminActivitiesSummary,
  getAdminStorageStatus,
  listAdminActivities,
  listAdminRegistrations,
  updateAdminActivity,
  updateAdminAttendance,
} from "../../controllers/medical-activities.controller";
import { requireAuth } from "../../middleware/requireAuth";
import { requireCsrf } from "../../middleware/requireCsrf";
import { requireRole } from "../../middleware/requireRole";
import { validateBody } from "../../middleware/validate";
import { asyncHandler } from "../../utils/asyncHandler";
import {
  activitySchema,
  attendanceSchema,
  cancelRegistrationSchema,
  declineRegistrationSchema,
  followUpParticipantSchema,
} from "../../validation/medical-activities.schema";

const router = Router();

router.use(requireAuth, requireRole("admin", "editor"));
router.get("/summary", asyncHandler(getAdminActivitiesSummary));
router.get("/storage-status", asyncHandler(getAdminStorageStatus));
router.get("/registrations/export.csv", requireRole("admin"), asyncHandler(exportAdminRegistrations));
router.get("/registrations", asyncHandler(listAdminRegistrations));
router.post("/registrations/follow-ups", requireCsrf, validateBody(followUpParticipantSchema), asyncHandler(addAdminFollowUpParticipant));
router.post("/registrations/:id/approve", requireCsrf, asyncHandler(approveAdminRegistration));
router.post("/registrations/:id/decline", requireCsrf, validateBody(declineRegistrationSchema), asyncHandler(declineAdminRegistration));
router.post("/registrations/:id/cancel", requireCsrf, validateBody(cancelRegistrationSchema), asyncHandler(cancelAdminRegistration));
router.put("/registrations/:id/attendance", requireCsrf, validateBody(attendanceSchema), asyncHandler(updateAdminAttendance));
router.get("/", asyncHandler(listAdminActivities));
router.post("/", requireCsrf, validateBody(activitySchema), asyncHandler(createAdminActivity));
router.delete("/:id", requireRole("admin"), requireCsrf, asyncHandler(deleteAdminActivity));
router.put("/:id", requireCsrf, validateBody(activitySchema), asyncHandler(updateAdminActivity));

export default router;
