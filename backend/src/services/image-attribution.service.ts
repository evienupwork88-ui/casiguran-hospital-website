import { env } from "../config/env";
import { PUBLIC_MEDIA_BUCKET_NAME } from "../config/media";
import { supabase } from "../config/supabase";

type UploadedImageBuffer = { buffer: Buffer };
const attributionsByBuffer = new WeakMap<Buffer, string>();

export function setImageAttribution(file: UploadedImageBuffer, attribution: string): void {
  attributionsByBuffer.set(file.buffer, attribution);
}

export function getImageAttribution(file: UploadedImageBuffer): string {
  const attribution = attributionsByBuffer.get(file.buffer);
  if (!attribution) throw new Error("Missing required image attribution.");
  return attribution;
}

function parseManagedImageUrl(imageUrl: string): { bucket: string; path: string } | null {
  let url: URL;
  let supabaseUrl: URL;
  try {
    url = new URL(imageUrl);
    supabaseUrl = new URL(env.supabaseUrl);
  } catch {
    return null;
  }

  if (url.origin !== supabaseUrl.origin) return null;
  const match = url.pathname.match(/^\/storage\/v1\/object\/(?:sign|public)\/([^/]+)\/(.+)$/);
  if (!match) return null;

  let bucket: string;
  let path: string;
  try {
    bucket = decodeURIComponent(match[1]);
    path = match[2].split("/").map(decodeURIComponent).join("/");
  } catch {
    return null;
  }

  if (![env.storageBucketName, PUBLIC_MEDIA_BUCKET_NAME].includes(bucket) || path.split("/").some((part) => part === "." || part === "..")) {
    return null;
  }
  return { bucket, path };
}

export async function getPublicImageAttribution(imageUrl: string): Promise<string | null> {
  const location = parseManagedImageUrl(imageUrl);
  if (!location) return null;

  const pathParts = location.path.split("/");
  const fileName = pathParts.pop();
  if (!fileName) return null;
  const folder = pathParts.join("/");
  const { data, error } = await supabase.storage.from(location.bucket).list(folder, {
    limit: 100,
    search: fileName,
  });
  if (error) throw new Error(`Failed to load image attribution: ${error.message}`);

  const file = (data ?? []).find((item) => item.name === fileName);
  const attribution = file?.metadata?.sourceCredit;
  return typeof attribution === "string" && attribution.trim() ? attribution.trim() : null;
}
