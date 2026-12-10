import dotenv from "dotenv";

dotenv.config();

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value || value.trim() === "") {
    console.error(`Missing required environment variable: ${name}`);
    console.error("Check backend/.env — see backend/.env.example for the full list.");
    process.exit(1);
  }
  return value;
}

function envString(name: string, fallback: string): string {
  const value = process.env[name];
  return value && value.trim() !== "" ? value : fallback;
}

function envNumber(name: string, fallback: number): number {
  const raw = process.env[name];
  if (!raw || raw.trim() === "") return fallback;
  const parsed = Number(raw);
  return Number.isNaN(parsed) ? fallback : parsed;
}

const nodeEnv = envString("NODE_ENV", "development");
const isProduction = nodeEnv === "production";
const trustProxyHopsRaw = process.env.TRUST_PROXY_HOPS;
const trustProxyHops = envNumber("TRUST_PROXY_HOPS", 0);
const sessionTtlHours = envNumber("SESSION_TTL_HOURS", 8);
const sessionIdleTimeoutRaw = process.env.SESSION_IDLE_TIMEOUT_MINUTES;
const sessionIdleTimeoutMinutes = sessionIdleTimeoutRaw?.trim()
  ? Number(sessionIdleTimeoutRaw)
  : 15;
if (!Number.isInteger(sessionTtlHours) || sessionTtlHours < 1) {
  throw new Error("SESSION_TTL_HOURS must be a positive whole number.");
}
if (
  !Number.isInteger(sessionIdleTimeoutMinutes)
  || sessionIdleTimeoutMinutes < 1
  || sessionIdleTimeoutMinutes > sessionTtlHours * 60
) {
  throw new Error("SESSION_IDLE_TIMEOUT_MINUTES must be a positive whole number no greater than the absolute session lifetime.");
}
const r2AccountId = envString("R2_ACCOUNT_ID", "");
const r2AccessKeyId = envString("R2_ACCESS_KEY_ID", "");
const r2SecretAccessKey = envString("R2_SECRET_ACCESS_KEY", "");
const r2BucketName = envString("R2_BUCKET_NAME", "");
const r2Configuration = [r2AccountId, r2AccessKeyId, r2SecretAccessKey, r2BucketName];
if (r2Configuration.some(Boolean) && !r2Configuration.every(Boolean)) {
  throw new Error("R2 audit archive requires R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, and R2_BUCKET_NAME.");
}
const corsAllowedOrigins = envString("CORS_ALLOWED_ORIGINS", "http://localhost:3000")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);
const frontendUrl = envString("FRONTEND_URL", corsAllowedOrigins[0] ?? "http://localhost:3000");
const erOccupancySyncSecret = envString("ER_OCCUPANCY_SYNC_SECRET", "");
if (erOccupancySyncSecret && erOccupancySyncSecret.length < 32) {
  throw new Error("ER_OCCUPANCY_SYNC_SECRET must contain at least 32 characters.");
}
const medicalDataEncryptionKey = envString("MEDICAL_DATA_ENCRYPTION_KEY", "");
if (
  medicalDataEncryptionKey
  && (!/^[A-Za-z0-9+/]{43}=$/.test(medicalDataEncryptionKey)
    || Buffer.from(medicalDataEncryptionKey, "base64").length !== 32)
) {
  throw new Error("MEDICAL_DATA_ENCRYPTION_KEY must be a base64-encoded 32-byte key.");
}

if (isProduction) {
  const requiredProductionSettings = [
    "CORS_ALLOWED_ORIGINS",
    "FRONTEND_URL",
    "GMAIL_SMTP_USER",
    "GMAIL_SMTP_APP_PASSWORD",
    "PASSWORD_RESET_EMAIL_FROM",
    "CONTACT_GMAIL_SMTP_USER",
    "CONTACT_GMAIL_SMTP_APP_PASSWORD",
    "CONTACT_INQUIRY_EMAIL_TO",
    "TURNSTILE_SECRET_KEY",
  ];
  const missingSettings = requiredProductionSettings.filter((name) => !process.env[name]?.trim());
  if (missingSettings.length) {
    throw new Error(`Missing required production environment variables: ${missingSettings.join(", ")}.`);
  }

  if (!trustProxyHopsRaw || !/^[1-9]\d*$/.test(trustProxyHopsRaw.trim()) || trustProxyHops < 1) {
    throw new Error("Production requires TRUST_PROXY_HOPS to be set to the exact positive number of trusted proxy hops.");
  }

  for (const origin of corsAllowedOrigins) {
    let parsedOrigin: URL;
    try {
      parsedOrigin = new URL(origin);
    } catch {
      throw new Error("CORS_ALLOWED_ORIGINS must contain valid HTTPS origins in production.");
    }
    if (parsedOrigin.protocol !== "https:" || parsedOrigin.origin !== origin) {
      throw new Error("CORS_ALLOWED_ORIGINS must contain valid HTTPS origins in production.");
    }
  }

  let parsedFrontendUrl: URL;
  try {
    parsedFrontendUrl = new URL(frontendUrl);
  } catch {
    throw new Error("FRONTEND_URL must be a valid HTTPS origin included in CORS_ALLOWED_ORIGINS in production.");
  }
  if (
    parsedFrontendUrl.protocol !== "https:"
    || parsedFrontendUrl.origin !== frontendUrl
    || !corsAllowedOrigins.includes(frontendUrl)
  ) {
    throw new Error("FRONTEND_URL must be a valid HTTPS origin included in CORS_ALLOWED_ORIGINS in production.");
  }
}

export const env = {
  nodeEnv,
  isProduction,
  port: envNumber("PORT", 4000),
  trustProxyHops,
  timezone: envString("TIMEZONE", "Asia/Manila"),

  corsAllowedOrigins,
  frontendUrl,

  supabaseUrl: requireEnv("SUPABASE_URL"),
  supabaseServiceRoleKey: requireEnv("SUPABASE_SERVICE_ROLE_KEY"),
  googleCalendarApiKey: envString("GOOGLE_CALENDAR_API_KEY", ""),
  erOccupancySyncSecret,
  medicalDataEncryptionKey,
  storageBucketName: envString("STORAGE_BUCKET_NAME", "cdh-documents"),
  approvalStagingBucketName: envString("APPROVAL_STAGING_BUCKET_NAME", "cdh-approval-staging"),
  maxUploadImageBytes: envNumber("MAX_UPLOAD_IMAGE_MB", 5) * 1024 * 1024,
  maxUploadDocBytes: envNumber("MAX_UPLOAD_DOC_MB", 15) * 1024 * 1024,
  maxOrgChartImageBytes: envNumber("ORG_CHART_IMAGE_MAX_UPLOAD_MB", 25) * 1024 * 1024,

  sessionCookieName: envString("SESSION_COOKIE_NAME", "cdh_session"),
  sessionCookieDomain: envString("SESSION_COOKIE_DOMAIN", ""),
  sessionSecret: requireEnv("SESSION_SECRET"),
  sessionTtlHours,
  sessionIdleTimeoutMinutes,
  preAuthSessionTtlMinutes: 10,

  csrfCookieName: "cdh_csrf",

  rateLimitPasswordResetMax: envNumber("RATE_LIMIT_PASSWORD_RESET_MAX", 5),
  rateLimitPasswordResetWindowMinutes: envNumber("RATE_LIMIT_PASSWORD_RESET_WINDOW_MINUTES", 15),
  gmailSmtpUser: envString("GMAIL_SMTP_USER", ""),
  gmailSmtpAppPassword: envString("GMAIL_SMTP_APP_PASSWORD", ""),
  passwordResetEmailFrom: envString("PASSWORD_RESET_EMAIL_FROM", ""),
  contactGmailSmtpUser: envString("CONTACT_GMAIL_SMTP_USER", ""),
  contactGmailSmtpAppPassword: envString("CONTACT_GMAIL_SMTP_APP_PASSWORD", ""),
  contactInquiryEmailTo: envString("CONTACT_INQUIRY_EMAIL_TO", ""),
  turnstileSecretKey: envString("TURNSTILE_SECRET_KEY", ""),
  r2ArchiveEnabled: r2Configuration.every(Boolean),
  r2AccountId,
  r2AccessKeyId,
  r2SecretAccessKey,
  r2BucketName,
};