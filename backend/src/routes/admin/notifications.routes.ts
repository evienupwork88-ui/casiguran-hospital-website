import { Router } from "express";
import { getAdminNotifications, markAdminNotificationsRead } from "../../controllers/admin-notifications.controller";
import { requireCsrf } from "../../middleware/requireCsrf";
import { requireAuth } from "../../middleware/requireAuth";
import { requireRole } from "../../middleware/requireRole";
import { asyncHandler } from "../../utils/asyncHandler";

const router = Router();

router.use(requireAuth, requireRole("admin", "editor"));
router.get("/", asyncHandler(getAdminNotifications));
router.post("/read", requireCsrf, asyncHandler(markAdminNotificationsRead));

export default router;
