import { Router } from "express";
import rateLimit from "express-rate-limit";
import {
  checkPublicActivityRegistration,
  getPublicActivity,
  listPublicActivities,
  submitPublicActivityRegistration,
} from "../../controllers/medical-activities.controller";
import { rejectHoneypot } from "../../middleware/contact-message-limits";
import { validateBody } from "../../middleware/validate";
import { verifyMedicalRegistrationTurnstile } from "../../middleware/verify-contact-turnstile";
import { asyncHandler } from "../../utils/asyncHandler";
import { registrationSchema, registrationStatusSchema } from "../../validation/medical-activities.schema";

const router = Router();
const registrationRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: true,
  legacyHeaders: false,
});
const statusRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
});

router.post("/registrations/status", statusRateLimit, validateBody(registrationStatusSchema), asyncHandler(checkPublicActivityRegistration));
router.get("/", asyncHandler(listPublicActivities));
router.get("/:id", asyncHandler(getPublicActivity));
router.post("/:activityId/registrations", registrationRateLimit, rejectHoneypot, validateBody(registrationSchema), verifyMedicalRegistrationTurnstile, asyncHandler(submitPublicActivityRegistration));

export default router;
