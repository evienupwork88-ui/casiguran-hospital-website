import type { Request } from "express";
import { setImageAttribution } from "../services/image-attribution.service";
import { AppError } from "../utils/AppError";

const MAX_CREDIT_LENGTH = 500;

function getUploadedFiles(req: Request): Express.Multer.File[] {
  if (req.file) return [req.file];
  if (Array.isArray(req.files)) return req.files;
  if (req.files) return Object.values(req.files).flat();
  return [];
}

export function registerImageAttributions(req: Request): void {
  const imageFiles = getUploadedFiles(req).filter((file) => file.mimetype.toLowerCase().startsWith("image/"));
  if (imageFiles.length === 0) return;

  const requestBody = req.approvalRequestBody ?? req.body;
  const rawCredits = requestBody?.imageCredits;
  if (typeof rawCredits !== "string") {
    throw new AppError(400, "Add a photo credit or source for every uploaded image.", "IMAGE_CREDIT_REQUIRED");
  }

  let credits: unknown;
  try {
    credits = JSON.parse(rawCredits);
  } catch {
    throw new AppError(400, "Image credits are invalid.", "INVALID_IMAGE_CREDITS");
  }

  if (!Array.isArray(credits) || credits.length !== imageFiles.length) {
    throw new AppError(400, "Add a photo credit or source for every uploaded image.", "IMAGE_CREDIT_REQUIRED");
  }

  for (const [index, file] of imageFiles.entries()) {
    const credit = credits[index];
    if (typeof credit !== "string" || !credit.trim() || credit.trim().length > MAX_CREDIT_LENGTH) {
      throw new AppError(400, "Each photo credit or source must be 1–500 characters.", "INVALID_IMAGE_CREDIT");
    }
    setImageAttribution(file, credit.trim());
  }
}
