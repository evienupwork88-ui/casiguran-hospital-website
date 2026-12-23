import type { Request, Response } from "express";
import { getPublicImageAttribution } from "../services/image-attribution.service";
import { AppError } from "../utils/AppError";

export async function getPublicImageAttributionController(req: Request, res: Response): Promise<void> {
  const imageUrl = req.query.url;
  if (typeof imageUrl !== "string" || imageUrl.length > 4096) {
    throw new AppError(400, "Provide a valid image URL.", "INVALID_IMAGE_URL");
  }

  const credit = await getPublicImageAttribution(imageUrl);
  res.setHeader("Cache-Control", "public, max-age=300");
  res.json({ credit });
}
