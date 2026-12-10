import { createCipheriv, createDecipheriv, createHmac, randomBytes } from "node:crypto";
import { env } from "../config/env";
import { AppError } from "./AppError";

function encryptionKey(): Buffer {
  const key = Buffer.from(env.medicalDataEncryptionKey, "base64");
  if (key.length !== 32) {
    throw new AppError(503, "Patient record storage is not configured.", "MEDICAL_DATA_STORAGE_UNAVAILABLE");
  }
  return key;
}

export function encryptMedicalValue(value: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  return `v1.${iv.toString("base64url")}.${cipher.getAuthTag().toString("base64url")}.${encrypted.toString("base64url")}`;
}

export function decryptMedicalValue(value: string | null): string | null {
  if (!value) return null;
  const [version, ivText, tagText, encryptedText] = value.split(".");
  if (version !== "v1" || !ivText || !tagText || encryptedText === undefined) {
    throw new Error("Stored patient data has an unsupported encrypted format.");
  }
  const decipher = createDecipheriv("aes-256-gcm", encryptionKey(), Buffer.from(ivText, "base64url"));
  decipher.setAuthTag(Buffer.from(tagText, "base64url"));
  return Buffer.concat([
    decipher.update(Buffer.from(encryptedText, "base64url")),
    decipher.final(),
  ]).toString("utf8");
}

export function createMedicalSearchToken(value: string): string {
  return createHmac("sha256", encryptionKey())
    .update(value.normalize("NFKC").trim().toLocaleLowerCase())
    .digest("hex");
}

export function createMedicalReference(): string {
  return `CDH-${randomBytes(24).toString("base64url").replace(/[-_]/g, "").toUpperCase()}`;
}

export function hashMedicalReference(reference: string): string {
  return createHmac("sha256", encryptionKey())
    .update(reference.trim().toUpperCase())
    .digest("hex");
}
