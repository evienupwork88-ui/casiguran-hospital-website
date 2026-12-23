import { getImageAttribution } from "./image-attribution.service";
import crypto from "node:crypto";
import { env } from "../config/env";
import { supabase } from "../config/supabase";
import { AppError } from "../utils/AppError";
import { sanitizeSvgUpload } from "../utils/sanitize-svg";
import type { UpdateNutritionAndDieteticsInput } from "../validation/nutrition-and-dietetics.schema";

type UploadedNutritionAndDieteticsImage = { buffer: Buffer; originalname: string; mimetype: string; size: number };
type NutritionAndDieteticsHighlight = { title: string; description: string };
type NutritionAndDieteticsSchedule = { clinic: string; days: string; hours: string; notes: string };

export type NutritionAndDieteticsContentRecord = {
  title: string;
  coverImages: { url: string }[];
  organizationalChartImageUrl: string | null;
  generalInformation: string;
  highlights: NutritionAndDieteticsHighlight[];
  clinicSchedule: NutritionAndDieteticsSchedule[];
  organizationalStructureDescription: string;
  updatedAt: string;
  updatedBy: string | null;
};

const imageFormats = {
  jpg: { mime: "image/jpeg", signature: (buffer: Buffer) => buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff },
  jpeg: { mime: "image/jpeg", signature: (buffer: Buffer) => buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff },
  png: { mime: "image/png", signature: (buffer: Buffer) => buffer.length >= 8 && buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) },
  webp: { mime: "image/webp", signature: (buffer: Buffer) => buffer.length >= 12 && buffer.toString("ascii", 0, 4) === "RIFF" && buffer.toString("ascii", 8, 12) === "WEBP" },
} as const;

const nutritionAndDieteticsColumns = "title, cover_image_paths, organizational_chart_image_path, general_information, highlights, clinic_schedule, organizational_structure_description, updated_at, updated_by";

async function mapNutritionAndDieteticsRow(row: any): Promise<NutritionAndDieteticsContentRecord> {
  const coverImages = await Promise.all(
    (row.cover_image_paths ?? []).map(async (path: string) => {
      const { data, error } = await supabase.storage.from(env.storageBucketName).createSignedUrl(path, 60 * 60 * 24);
      if (error) throw new Error(`Failed to create Nutrition and Dietetics Department cover image link: ${error.message}`);
      return { url: data.signedUrl };
    }),
  );
  let organizationalChartImageUrl: string | null = null;
  if (row.organizational_chart_image_path) {
    const { data, error } = await supabase.storage.from(env.storageBucketName).createSignedUrl(row.organizational_chart_image_path, 60 * 60 * 24);
    if (error) throw new Error(`Failed to create Nutrition and Dietetics Department organizational chart image link: ${error.message}`);
    organizationalChartImageUrl = data.signedUrl;
  }
  return {
    title: row.title,
    coverImages,
    organizationalChartImageUrl,
    generalInformation: row.general_information,
    highlights: row.highlights ?? [],
    clinicSchedule: row.clinic_schedule ?? [],
    organizationalStructureDescription: row.organizational_structure_description ?? "",
    updatedAt: row.updated_at,
    updatedBy: row.updated_by ?? null,
  };
}

async function getNutritionAndDieteticsRow() {
  const { data, error } = await supabase.from("nutrition_and_dietetics_content").select(nutritionAndDieteticsColumns).eq("id", 1).single();
  if (error) throw new Error(`Failed to load Nutrition and Dietetics Department content: ${error.message}`);
  return data;
}

export async function getNutritionAndDieteticsContent(): Promise<NutritionAndDieteticsContentRecord> {
  return mapNutritionAndDieteticsRow(await getNutritionAndDieteticsRow());
}

export async function updateNutritionAndDieteticsContent(input: UpdateNutritionAndDieteticsInput, updatedById: string): Promise<NutritionAndDieteticsContentRecord> {
  const { data, error } = await supabase
    .from("nutrition_and_dietetics_content")
    .update({
      title: input.title,
      general_information: input.generalInformation,
      highlights: input.highlights,
      clinic_schedule: input.clinicSchedule,
      organizational_structure_description: input.organizationalStructureDescription,
      updated_by: updatedById,
    })
    .eq("id", 1)
    .select(nutritionAndDieteticsColumns)
    .single();
  if (error) throw new Error(`Failed to save Nutrition and Dietetics Department content: ${error.message}`);
  return mapNutritionAndDieteticsRow(data);
}

function validateNutritionAndDieteticsImage(file: UploadedNutritionAndDieteticsImage): { extension: string; mime: string; buffer?: Buffer } {
  if (file.size > env.maxUploadImageBytes) {
    throw new AppError(400, "Each Nutrition and Dietetics Department image must be within the configured image size limit.", "FILE_TOO_LARGE");
  }
  const extension = file.originalname.toLowerCase().match(/\.([a-z0-9]+)$/)?.[1] ?? "";
  const expected = imageFormats[extension as keyof typeof imageFormats];
  if (!expected || file.mimetype.toLowerCase() !== expected.mime || !expected.signature(file.buffer)) {
    throw new AppError(400, "Upload valid JPG, PNG, or WebP images.", "INVALID_COVER_IMAGE");
  }
  return { extension, mime: expected.mime };
}

export async function addNutritionAndDieteticsCoverImages(files: UploadedNutritionAndDieteticsImage[], updatedById: string): Promise<NutritionAndDieteticsContentRecord> {
  if (files.length === 0) throw new AppError(400, "Choose at least one image to upload.", "COVER_IMAGE_REQUIRED");
  const validated = files.map(validateNutritionAndDieteticsImage);
  const existing = await getNutritionAndDieteticsRow();
  const existingPaths: string[] = existing.cover_image_paths ?? [];
  if (existingPaths.length + files.length > 10) {
    throw new AppError(400, "The Nutrition and Dietetics Department gallery can contain up to 10 images.", "TOO_MANY_COVER_IMAGES");
  }

  const uploadedPaths: string[] = [];
  for (const [index, file] of files.entries()) {
    const storagePath = `nutrition_and_dietetics/${crypto.randomUUID()}.${validated[index].extension}`;
    const { error } = await supabase.storage.from(env.storageBucketName).upload(storagePath, file.buffer, {
      contentType: validated[index].mime,
      cacheControl: "3600",

      metadata: { sourceCredit: getImageAttribution(file) },
      upsert: false,
    });
    if (error) {
      if (uploadedPaths.length) {
        const { error: cleanupError } = await supabase.storage.from(env.storageBucketName).remove(uploadedPaths);
        if (cleanupError) throw new Error(`Failed to upload Nutrition and Dietetics Department images and clean up earlier uploads: ${error.message}; ${cleanupError.message}`);
      }
      throw new Error(`Failed to upload Nutrition and Dietetics Department image: ${error.message}`);
    }
    uploadedPaths.push(storagePath);
  }

  const { data, error } = await supabase
    .from("nutrition_and_dietetics_content")
    .update({ cover_image_paths: [...existingPaths, ...uploadedPaths], updated_by: updatedById })
    .eq("id", 1)
    .select(nutritionAndDieteticsColumns)
    .single();
  if (error) {
    const { error: cleanupError } = await supabase.storage.from(env.storageBucketName).remove(uploadedPaths);
    if (cleanupError) throw new Error(`Failed to save Nutrition and Dietetics Department images and clean up uploaded images: ${error.message}; ${cleanupError.message}`);
    throw new Error(`Failed to save Nutrition and Dietetics Department images: ${error.message}`);
  }
  return mapNutritionAndDieteticsRow(data);
}

export async function removeNutritionAndDieteticsCoverImage(index: number, updatedById: string): Promise<NutritionAndDieteticsContentRecord> {
  if (!Number.isInteger(index) || index < 0) throw new AppError(400, "Invalid Nutrition and Dietetics Department image index.", "INVALID_IMAGE_INDEX");
  const existing = await getNutritionAndDieteticsRow();
  const paths: string[] = existing.cover_image_paths ?? [];
  if (index >= paths.length) throw new AppError(404, "Nutrition and Dietetics Department image not found.", "IMAGE_NOT_FOUND");

  const [removedPath] = paths.splice(index, 1);
  const { data, error } = await supabase
    .from("nutrition_and_dietetics_content")
    .update({ cover_image_paths: paths, updated_by: updatedById })
    .eq("id", 1)
    .select(nutritionAndDieteticsColumns)
    .single();
  if (error) throw new Error(`Failed to remove Nutrition and Dietetics Department image: ${error.message}`);

  const { error: storageError } = await supabase.storage.from(env.storageBucketName).remove([removedPath]);
  if (storageError) throw new Error(`Nutrition and Dietetics Department image removed from the page, but its stored file could not be deleted: ${storageError.message}`);
  return mapNutritionAndDieteticsRow(data);
}

export async function replaceNutritionAndDieteticsOrganizationalChart(
  file: UploadedNutritionAndDieteticsImage,
  updatedById: string,
): Promise<NutritionAndDieteticsContentRecord> {
  const extension = file.originalname.toLowerCase().match(/\.([a-z0-9]+)$/)?.[1] ?? "";
  const validated = extension === "svg"
    ? sanitizeSvgUpload(file, env.maxOrgChartImageBytes, "Nutrition and Dietetics Department organizational chart")
    : validateNutritionAndDieteticsImage(file);
  const existing = await getNutritionAndDieteticsRow();
  const storagePath = `nutrition_and_dietetics/organizational-chart-${crypto.randomUUID()}.${validated.extension}`;
  const { error: uploadError } = await supabase.storage.from(env.storageBucketName).upload(storagePath, validated.buffer ?? file.buffer, {
    contentType: validated.mime,
    cacheControl: "3600",

    metadata: { sourceCredit: getImageAttribution(file) },
    upsert: false,
  });
  if (uploadError) throw new Error(`Failed to upload Nutrition and Dietetics Department organizational chart: ${uploadError.message}`);

  const { data, error } = await supabase
    .from("nutrition_and_dietetics_content")
    .update({ organizational_chart_image_path: storagePath, updated_by: updatedById })
    .eq("id", 1)
    .select(nutritionAndDieteticsColumns)
    .single();
  if (error) {
    const { error: cleanupError } = await supabase.storage.from(env.storageBucketName).remove([storagePath]);
    if (cleanupError) throw new Error(`Failed to save Nutrition and Dietetics Department organizational chart and clean up uploaded image: ${error.message}; ${cleanupError.message}`);
    throw new Error(`Failed to save Nutrition and Dietetics Department organizational chart: ${error.message}`);
  }

  if (existing.organizational_chart_image_path) {
    const { error: removeError } = await supabase.storage.from(env.storageBucketName).remove([existing.organizational_chart_image_path]);
    if (removeError) throw new Error(`Nutrition and Dietetics Department chart saved, but the previous chart image could not be removed: ${removeError.message}`);
  }

  return mapNutritionAndDieteticsRow(data);
}
