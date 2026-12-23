import { getImageAttribution } from "./image-attribution.service";
import crypto from "node:crypto";
import { env } from "../config/env";
import { supabase } from "../config/supabase";
import { AppError } from "../utils/AppError";
import { sanitizeSvgUpload } from "../utils/sanitize-svg";
import type { HimdSection, UpdateHimdContentInput } from "../validation/himd.schema";

type UploadedHimdImage = { buffer: Buffer; originalname: string; mimetype: string; size: number };
type HimdHighlight = { title: string; description: string };
type HimdSchedule = { clinic: string; days: string; hours: string; notes: string };

export type HimdContentRecord = {
  section: HimdSection;
  title: string;
  officialEmail: string;
  organizationalChartImageUrl: string | null;
  generalInformation: string;
  highlights: HimdHighlight[];
  clinicSchedule: HimdSchedule[];
  organizationalStructureDescription: string;
  updatedAt: string;
  updatedBy: string | null;
};

export type HimdSlideshowRecord = { coverImages: { url: string }[] };

const imageFormats = {
  jpg: { mime: "image/jpeg", signature: (buffer: Buffer) => buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff },
  jpeg: { mime: "image/jpeg", signature: (buffer: Buffer) => buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff },
  png: { mime: "image/png", signature: (buffer: Buffer) => buffer.length >= 8 && buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) },
  webp: { mime: "image/webp", signature: (buffer: Buffer) => buffer.length >= 12 && buffer.toString("ascii", 0, 4) === "RIFF" && buffer.toString("ascii", 8, 12) === "WEBP" },
} as const;

const columns = "section, title, official_email, organizational_chart_image_path, general_information, highlights, clinic_schedule, organizational_structure_description, updated_at, updated_by";

async function mapRow(row: any): Promise<HimdContentRecord> {
  let organizationalChartImageUrl: string | null = null;
  if (row.organizational_chart_image_path) {
    const { data, error } = await supabase.storage.from(env.storageBucketName).createSignedUrl(row.organizational_chart_image_path, 60 * 60 * 24);
    if (error) throw new Error(`Failed to create HIMD ${row.section} organizational chart link: ${error.message}`);
    organizationalChartImageUrl = data.signedUrl;
  }
  return {
    section: row.section,
    title: row.title,
    officialEmail: row.official_email ?? "",
    organizationalChartImageUrl,
    generalInformation: row.general_information,
    highlights: row.highlights ?? [],
    clinicSchedule: row.clinic_schedule ?? [],
    organizationalStructureDescription: row.organizational_structure_description ?? "",
    updatedAt: row.updated_at,
    updatedBy: row.updated_by ?? null,
  };
}

async function getHimdSlideshowRow() {
  const { data, error } = await supabase.from("himd_slideshow").select("cover_image_paths").eq("id", 1).single();
  if (error) throw new Error(`Failed to load HIMD slideshow: ${error.message}`);
  return data;
}

async function mapHimdSlideshow(paths: string[]): Promise<HimdSlideshowRecord> {
  const coverImages = await Promise.all(paths.map(async (path) => {
    const { data, error } = await supabase.storage.from(env.storageBucketName).createSignedUrl(path, 60 * 60 * 24);
    if (error) throw new Error(`Failed to create HIMD slideshow image link: ${error.message}`);
    return { url: data.signedUrl };
  }));
  return { coverImages };
}

export async function getHimdSlideshow(): Promise<HimdSlideshowRecord> {
  const row = await getHimdSlideshowRow();
  return mapHimdSlideshow(row.cover_image_paths ?? []);
}

async function getRow(section: HimdSection) {
  const { data, error } = await supabase.from("himd_content").select(columns).eq("section", section).single();
  if (error) throw new Error(`Failed to load HIMD ${section} content: ${error.message}`);
  return data;
}

export async function getHimdContent(section: HimdSection): Promise<HimdContentRecord> {
  return mapRow(await getRow(section));
}

export async function updateHimdContent(section: HimdSection, input: UpdateHimdContentInput, updatedById: string): Promise<HimdContentRecord> {
  const { data, error } = await supabase
    .from("himd_content")
    .update({
      title: input.title,
      official_email: section === "him-service" ? input.officialEmail?.trim() || null : null,
      general_information: input.generalInformation,
      highlights: input.highlights,
      clinic_schedule: input.clinicSchedule,
      organizational_structure_description: input.organizationalStructureDescription,
      updated_by: updatedById,
    })
    .eq("section", section)
    .select(columns)
    .single();
  if (error) throw new Error(`Failed to save HIMD ${section} content: ${error.message}`);
  return mapRow(data);
}

function validateImage(file: UploadedHimdImage): { extension: string; mime: string; buffer?: Buffer } {
  if (file.size > env.maxUploadImageBytes) {
    throw new AppError(400, "Each HIMD gallery image must be within the configured image size limit.", "FILE_TOO_LARGE");
  }
  const extension = file.originalname.toLowerCase().match(/\.([a-z0-9]+)$/)?.[1] ?? "";
  const expected = imageFormats[extension as keyof typeof imageFormats];
  if (!expected || file.mimetype.toLowerCase() !== expected.mime || !expected.signature(file.buffer)) {
    throw new AppError(400, "Upload valid JPG, PNG, or WebP images.", "INVALID_COVER_IMAGE");
  }
  return { extension, mime: expected.mime };
}

export async function addHimdCoverImages(files: UploadedHimdImage[], updatedById: string): Promise<HimdSlideshowRecord> {
  if (files.length === 0) throw new AppError(400, "Choose at least one image to upload.", "COVER_IMAGE_REQUIRED");
  const validated = files.map(validateImage);
  const existing = await getHimdSlideshowRow();
  const existingPaths: string[] = existing.cover_image_paths ?? [];
  if (existingPaths.length + files.length > 30) {
    throw new AppError(400, "The HIMD slideshow can contain up to 30 images.", "TOO_MANY_COVER_IMAGES");
  }

  const uploadedPaths: string[] = [];
  for (const [index, file] of files.entries()) {
    const storagePath = `himd/shared/${crypto.randomUUID()}.${validated[index].extension}`;
    const { error } = await supabase.storage.from(env.storageBucketName).upload(storagePath, file.buffer, {
      contentType: validated[index].mime,
      cacheControl: "3600",

      metadata: { sourceCredit: getImageAttribution(file) },
      upsert: false,
    });
    if (error) {
      if (uploadedPaths.length) {
        const { error: cleanupError } = await supabase.storage.from(env.storageBucketName).remove(uploadedPaths);
        if (cleanupError) throw new Error(`Failed to upload HIMD slideshow images and clean up earlier uploads: ${error.message}; ${cleanupError.message}`);
      }
      throw new Error(`Failed to upload HIMD slideshow image: ${error.message}`);
    }
    uploadedPaths.push(storagePath);
  }

  const { data, error } = await supabase
    .from("himd_slideshow")
    .update({ cover_image_paths: [...existingPaths, ...uploadedPaths], updated_by: updatedById })
    .eq("id", 1)
    .select("cover_image_paths")
    .single();
  if (error) {
    const { error: cleanupError } = await supabase.storage.from(env.storageBucketName).remove(uploadedPaths);
    if (cleanupError) throw new Error(`Failed to save HIMD slideshow images and clean up uploaded files: ${error.message}; ${cleanupError.message}`);
    throw new Error(`Failed to save HIMD slideshow images: ${error.message}`);
  }
  return mapHimdSlideshow(data.cover_image_paths ?? []);
}

export async function removeHimdCoverImage(index: number, updatedById: string): Promise<HimdSlideshowRecord> {
  if (!Number.isInteger(index) || index < 0) throw new AppError(400, "Invalid HIMD image index.", "INVALID_IMAGE_INDEX");
  const existing = await getHimdSlideshowRow();
  const paths: string[] = existing.cover_image_paths ?? [];
  if (index >= paths.length) throw new AppError(404, "HIMD image not found.", "IMAGE_NOT_FOUND");
  const [removedPath] = paths.splice(index, 1);
  const { data, error } = await supabase
    .from("himd_slideshow")
    .update({ cover_image_paths: paths, updated_by: updatedById })
    .eq("id", 1)
    .select("cover_image_paths")
    .single();
  if (error) throw new Error(`Failed to remove HIMD slideshow image: ${error.message}`);
  const { error: storageError } = await supabase.storage.from(env.storageBucketName).remove([removedPath]);
  if (storageError) throw new Error(`HIMD slideshow image removed from the page, but its stored file could not be deleted: ${storageError.message}`);
  return mapHimdSlideshow(data.cover_image_paths ?? []);
}

export async function replaceHimdOrganizationalChart(section: HimdSection, file: UploadedHimdImage, updatedById: string): Promise<HimdContentRecord> {
  const extension = file.originalname.toLowerCase().match(/\.([a-z0-9]+)$/)?.[1] ?? "";
  const validated = extension === "svg"
    ? sanitizeSvgUpload(file, env.maxOrgChartImageBytes, `HIMD ${section} organizational chart`)
    : validateImage(file);
  const existing = await getRow(section);
  const storagePath = `himd/${section}/organizational-chart-${crypto.randomUUID()}.${validated.extension}`;
  const { error: uploadError } = await supabase.storage.from(env.storageBucketName).upload(storagePath, validated.buffer ?? file.buffer, {
    contentType: validated.mime,
    cacheControl: "3600",

    metadata: { sourceCredit: getImageAttribution(file) },
    upsert: false,
  });
  if (uploadError) throw new Error(`Failed to upload HIMD ${section} organizational chart: ${uploadError.message}`);
  const { data, error } = await supabase
    .from("himd_content")
    .update({ organizational_chart_image_path: storagePath, updated_by: updatedById })
    .eq("section", section)
    .select(columns)
    .single();
  if (error) {
    const { error: cleanupError } = await supabase.storage.from(env.storageBucketName).remove([storagePath]);
    if (cleanupError) throw new Error(`Failed to save HIMD ${section} chart and clean up uploaded file: ${error.message}; ${cleanupError.message}`);
    throw new Error(`Failed to save HIMD ${section} chart: ${error.message}`);
  }
  if (existing.organizational_chart_image_path) {
    const { error: removeError } = await supabase.storage.from(env.storageBucketName).remove([existing.organizational_chart_image_path]);
    if (removeError) throw new Error(`HIMD ${section} chart saved, but the previous chart could not be removed: ${removeError.message}`);
  }
  return mapRow(data);
}
