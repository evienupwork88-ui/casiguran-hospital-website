import { Router } from "express";
import {
  getPublicEmergencyDepartment,
  getPublicEmergencyDepartmentOccupancy,
} from "../../controllers/emergency-department.controller";
import { asyncHandler } from "../../utils/asyncHandler";

const router = Router();

router.get("/occupancy", asyncHandler(getPublicEmergencyDepartmentOccupancy));
router.get("/", asyncHandler(getPublicEmergencyDepartment));

export default router;
