import { Router } from "express";
import { getPublicImageAttributionController } from "../../controllers/public-image-attribution.controller";
import { asyncHandler } from "../../utils/asyncHandler";

const router = Router();

router.get("/", asyncHandler(getPublicImageAttributionController));

export default router;
