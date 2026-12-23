# 0015 - Medical Activities Registration and Patient Data

Date: 2026-12-07
Status: Accepted (amended 2026-12-08)

## Context

The hospital requested reusable public medical activity listings, new-patient registration, staff approval, attendance, and follow-up management. The module handles identifiable and potentially sensitive health information, but the hospital has not yet supplied an approved retention period.

## Decision

- Extend the existing Next.js, Express, and Supabase architecture; do not create a separate portal or replace authentication.
- Limit identifiable records to the existing Admin and Editor roles as selected by the project owner. Require existing MFA/session authentication and CSRF protection for staff mutations.
- Encrypt patient fields with AES-256-GCM using a server-only `MEDICAL_DATA_ENCRYPTION_KEY`; store only a keyed hash for public reference lookup.
- Retain all activity registration records permanently for future follow-up, as clarified by the project owner in the amendment below.
- Make slot approval a database transaction that locks the activity before counting approved registrations.
- Store no patient details in request audit events. Do not automatically purge registration rows.
- Send status and important activity-detail-change emails only when the patient supplies an email and consents. The configured SMTP service's acceptance is reported, not guaranteed inbox delivery. No SMS integration is included.

## Consequences

Migrations 0074–0079 and matching backend/frontend deployment are required. Configure a secure 32-byte encryption key on the backend host before accepting registrations. The current Admin/Editor roles are broad content roles rather than dedicated clinical roles; an access-role redesign should precede production use if the hospital requires narrower clinical access.

## Amendment - Permanent Registration Records

Date: 2026-12-08

The project owner clarified that all activity registrations, including follow-up records, must remain available for future patient follow-up.

- Migration 0075 sets existing and future registration `expires_at` values to PostgreSQL `infinity` and turns the previous purge RPC into a no-op.
- The backend no longer requires a retention-period setting or runs a purge worker. Registration records remain encrypted and access-controlled.
- The old retention-policy table is retained for compatibility but is no longer consulted.
- Permanent retention increases privacy and breach impact. The hospital must govern authorized access, backups, audit, and any lawful correction/deletion process. Records purged before migration 0075 cannot be recovered by this change.

## Amendment - Deleting Mistaken Activities

Date: 2026-12-08

The project owner clarified that a mistaken activity must be deletable even when participants already registered, because it can be recreated.

- Migration 0077 changes the registration foreign key to cascade-delete all registrations when the parent activity is deleted.
- The Admin UI displays an irreversible-data warning before delete confirmation.
- Deleting the activity permanently removes its linked patient registration records from the active database; configured backups may retain copies until they expire. This is an explicit exception to normal permanent retention.

## Amendment - Exact Duplicate Registration Prevention

Date: 2026-12-09

- Reject a new or staff-added registration when the same activity already has a pending or approved record with the same normalized full name, date of birth, and contact number.
- Enforce this in the API and with a partial unique database index to prevent concurrent duplicates.
- Declined and cancelled records do not block a corrected retry. Fuzzy matches remain staff-review indicators, not automatic rejections.
