import rateLimit from "express-rate-limit";
import { Router } from "express";
import { syncEmergencyDepartmentOccupancyController } from "../../controllers/emergency-department.controller";
import { requireErOccupancySyncSecret } from "../../middleware/requireErOccupancySyncSecret";
import { validateBody } from "../../middleware/validate";
import { asyncHandler } from "../../utils/asyncHandler";
import { syncEmergencyDepartmentOccupancySchema } from "../../validation/emergency-department.schema";

const router = Router();

router.post(
  "/",
  rateLimit({
    windowMs: 60 * 1000,
    limit: 60,
    standardHeaders: true,
    legacyHeaders: false,
  }),
  requireErOccupancySyncSecret,
  validateBody(syncEmergencyDepartmentOccupancySchema),
  asyncHandler(syncEmergencyDepartmentOccupancyController),
);

export default router;
