import crypto from "node:crypto";
import { supabase } from "../config/supabase";
import { env } from "../config/env";

/**
 * Server-side opaque sessions (see docs/blueprint.md, Section 6) —
 * deliberately NOT JWTs. The raw token goes to the browser in an
 * httpOnly cookie; only its hash is ever stored, so a database leak
 * alone can't be used to impersonate a session. Revocation is a single
 * UPDATE, unlike a JWT, which stays valid until it naturally expires.
 */

export interface SessionRecord {
  id: string;
  adminUserId: string;
  expiresAt: string;
  lastActivityAt: string;
  mfaVerifiedAt: string | null;
  mfaSetupSecretEncrypted: string | null;
  mfaSetupExpiresAt: string | null;
}

function hashToken(rawToken: string): string {
  // SHA-256, not bcrypt: this hash exists purely for fast equality
  // lookup on every request, not to resist offline guessing of a
  // human-chosen secret (that's what bcrypt is for, on passwords).
  return crypto.createHash("sha256").update(rawToken).digest("hex");
}

export async function createSession(
  adminUserId: string,
  meta: { userAgent?: string; ipAddress?: string }
): Promise<{ rawToken: string; expiresAt: Date }> {
  const rawToken = crypto.randomBytes(32).toString("hex");
  const tokenHash = hashToken(rawToken);
  const createdAt = new Date();
  const expiresAt = new Date(createdAt.getTime() + env.preAuthSessionTtlMinutes * 60 * 1000);

  const { error } = await supabase.from("sessions").insert({
    token_hash: tokenHash,
    admin_user_id: adminUserId,
    user_agent: meta.userAgent ?? null,
    ip_address: meta.ipAddress ?? null,
    last_activity_at: createdAt.toISOString(),
    expires_at: expiresAt.toISOString(),
  });

  if (error) {
    throw new Error(`Failed to create session: ${error.message}`);
  }

  return { rawToken, expiresAt };
}

/**
 * Looks up a session by its raw (cookie) token. Returns null for
 * anything invalid, expired, or revoked — callers don't need to
 * distinguish why, they just get "not authenticated" either way.
 */
export async function findValidSession(rawToken: string): Promise<SessionRecord | null> {
  const tokenHash = hashToken(rawToken);

  const { data, error } = await supabase
    .from("sessions")
    .select("id, admin_user_id, expires_at, last_activity_at, revoked_at, mfa_verified_at, mfa_setup_secret_encrypted, mfa_setup_expires_at")
    .eq("token_hash", tokenHash)
    .is("revoked_at", null)
    .maybeSingle();

  if (error || !data) return null;

  const now = Date.now();
  const lastActivityAt = new Date(data.last_activity_at).getTime();
  if (
    new Date(data.expires_at).getTime() <= now
    || now - lastActivityAt >= env.sessionIdleTimeoutMinutes * 60 * 1000
  ) {
    return null;
  }

  return {
    id: data.id,
    adminUserId: data.admin_user_id,
    expiresAt: data.expires_at,
    lastActivityAt: data.last_activity_at,
    mfaVerifiedAt: data.mfa_verified_at,
    mfaSetupSecretEncrypted: data.mfa_setup_secret_encrypted,
    mfaSetupExpiresAt: data.mfa_setup_expires_at,
  };
}

export async function recordSessionActivity(sessionId: string, adminUserId: string): Promise<string | null> {
  const now = new Date();
  const nowIso = now.toISOString();
  const idleCutoff = new Date(now.getTime() - env.sessionIdleTimeoutMinutes * 60 * 1000).toISOString();
  const { data, error } = await supabase
    .from("sessions")
    .update({ last_activity_at: nowIso })
    .eq("id", sessionId)
    .eq("admin_user_id", adminUserId)
    .is("revoked_at", null)
    .gt("expires_at", nowIso)
    .gt("last_activity_at", idleCutoff)
    .select("expires_at")
    .maybeSingle();

  if (error) {
    throw new Error(`Failed to update session activity: ${error.message}`);
  }

  return data?.expires_at ?? null;
}

export async function revokeSession(rawToken: string): Promise<void> {
  const tokenHash = hashToken(rawToken);
  await supabase
    .from("sessions")
    .update({ revoked_at: new Date().toISOString() })
    .eq("token_hash", tokenHash);
}

export async function revokeStaffSessions(userId: string, exceptSessionId?: string): Promise<void> {
  let query = supabase
    .from("sessions")
    .update({ revoked_at: new Date().toISOString() })
    .eq("admin_user_id", userId)
    .is("revoked_at", null);

  if (exceptSessionId) query = query.neq("id", exceptSessionId);

  const { error } = await query;
  if (error) {
    throw new Error(`Failed to revoke staff sessions: ${error.message}`);
  }
}
