# Database Setup

Schema source of truth: [`docs/blueprint.md`](../../docs/blueprint.md), Section 4.
No ORM/migration tool in use yet — plain SQL files, applied by hand
through the Supabase dashboard. Simple on purpose at this stage;
revisit only if that becomes a real pain point.

## 1. Create a Supabase project (skip if you already have one)

1. [supabase.com](https://supabase.com) → New project.
2. Note the **Project URL** and the **`service_role` secret key**
   (Project Settings → API) — you'll need both for `backend/.env`.
   The `service_role` key is powerful (bypasses Row Level Security)
   and must never be exposed to the frontend or committed to git.

## 2. Apply the schema

1. In the Supabase dashboard: **SQL Editor → New query**.
2. Paste the entire contents of
   [`migrations/0001_initial_schema.sql`](migrations/0001_initial_schema.sql).
3. Run it.

This creates the initial 9 tables from the blueprint (later numbered
migrations add the structured Key Officials table), enables Row Level
Security on each with no public policies (the backend's `service_role`
key bypasses RLS entirely — RLS is on as a deny-by-default safety net,
not because anything currently relies on a policy), and seeds:
- `site_settings` — one empty row (the app expects exactly one to
  always exist)
- `pages` — six placeholder rows (`mandate`, `about`, `hospital-history`,
  `vision`, `mission`, `service-pledge`), each with clearly-labeled
  placeholder text until the hospital provides real content.
  `vision` and `mission` are stored as separate records even though
  they render together on the public `/vision-mission` page.
  Key Officials profiles are added by migration 0010.

After the initial schema, apply the numbered migrations required by
the application. Migration 0010 is required for the Key Officials
admin and public pages on both new and existing databases. Run migration
0011 before using the updated staff-user or password-reset features and
before running the updated admin seed script.
Migration 0012 is also required before accessing the Hospital History
editor under Admin → Documents.
Migration 0013 is required before using the Trainings page and manager.
Migrations 0014–0042 created and expanded the legacy database-backed Contact Messages inbox. Migration 0065 removes that table and permanently deletes its stored rows as the public Contact form moves to email-only delivery.
Migration 0015 is required for separately stored Contact form name fields.
Migration 0016 is required for admin activity and authentication audit history.
Migration 0017 is required to store official positions separately for the three department-head profiles.
Migration 0018 is required to allow either an email address or cellphone number on Contact messages.
Migration 0019 is required for the public Rate and Fees tabs and Admin CMS.
Migration 0020 preloads the fee items and prices shown in the supplied rate-list images. Prices remain editable in the Admin CMS.
Migration 0021 creates the OPD page content and clinic schedule editor.
Migration 0022 converts the OPD cover photo into a multi-image gallery.
Migration 0023 adds a separate OPD organizational chart image, independent of the hospital-wide chart document.
Migration 0024 creates the Radiology page content and slideshow editor.
Migration 0025 adds a separate Radiology organizational chart image and description.
Migration 0026 creates the Emergency Department page, image gallery, content editor, schedule, and separate organizational chart.
Migration 0027 converts the Hospital History cover photo into a multi-image header slideshow.
Migration 0028 creates the Dental Department page, gallery, service schedule, and organizational chart editor.
Migration 0029 originally created the Family and Community Medicine page, gallery, service schedule, and organizational chart editor. Migration 0051 removes this feature and its database table.
Migration 0030 creates the Medical Social Service Department page, gallery, service schedule, and organizational chart editor.
Migration 0031 creates the Nutrition and Dietetics Department page, gallery, service schedule, and organizational chart editor.
Migration 0032 creates the Pharmacy Department page, gallery, service schedule, and organizational chart editor.
Migration 0033 creates the Pathology and Laboratories page, gallery, service schedule, and organizational chart editor.
Migration 0034 creates the Nursing Service page, gallery, service schedule, and organizational chart editor.
Migration 0035 creates separate CMS content, galleries, schedules, and organizational charts for the three Health Information Management Department tabs.
Migration 0036 creates separate CMS content, galleries, schedules, and organizational charts for the Billing and Claims tabs.
Migration 0037 creates the General Medicine page content, gallery, service schedule, and organizational chart editor.
Migration 0038 creates the Obstetrics and Gynecology page content, gallery, service schedule, and organizational chart editor.
Migration 0039 creates the Pediatrics page content, gallery, service schedule, and organizational chart editor.
Migration 0040 permanently deletes the legacy Services records and drops the unused `services` table.
Migration 0041 combines existing HIMD section galleries into one shared slideshow for the entire HIMD page.
Migration 0042 adds contact-message triage/audit fields and the editable FAQ CMS. Apply it before deploying these features.
Migration 0043 adds editor change requests and a private Supabase Storage bucket for staged uploads. Apply it before enabling editor approvals.
Migration 0044 adds optional external links to news previews. Apply it before saving Facebook post URLs in the News CMS.
Migration 0045 adds optional external links to events. Apply it before saving event links in the Events CMS.
Migration 0046 adds shared preview captions, cover images, and external links to announcements, plus preview captions to events. Apply it before using the shared News and Updates form.
Migration 0047 adds manually selected public display dates to news and announcements. Apply it before using the date field in the News and Updates CMS.
Migration 0048 creates the editable homepage photo gallery. Apply it before uploading homepage gallery photos.
Migration 0049 creates the Key Officials header slideshow. Apply it before uploading Key Officials header photos.
Migration 0050 creates the Citizen's Charter header slideshow. Apply it before uploading Citizen's Charter header photos.
Migration 0052 adds an official email field for the HIM Service section.
Migration 0053 replaces all existing laboratory rate rows with the supplied laboratory and send-out pricelists. Existing laboratory rows are permanently deleted when the migration runs.
Migration 0054 removes the former date from the laboratory rate section label for databases where migration 0053 was already applied.
Migration 0055 creates the editable Rate and Fees header slideshow.
Migrations 0056–0060 add security hardening, immutable roles, protected audit monitoring, staff-update MFA step-up, and progressive request cooldowns. Apply them in numerical order; migration 0060 requires the login-throttle table created by 0056. Migration 0061 is an optional one-time reset for lockout state accumulated under the older cooldown policy. Migration 0062 enables unread rejection notifications for Editors. Migration 0063 adds durable email delivery and retry state for new Editor change requests; apply it before deploying the matching backend.
Migration 0066 replaces the old email-code password recovery flow with hashed, single-use, 10-minute reset links. Apply it before deploying the matching backend. Set `FRONTEND_URL` to the public frontend origin and configure the existing Gmail SMTP variables before enabling password reset.
Migration 0067 creates the public `cdh-public-media` Supabase Storage bucket used for News, Updates, and Events cover-image uploads. Apply it before deploying the matching backend; uploads are validated and written by the API using its server-side service-role key.
Migration 0069 adds grouped, price-free Radiology services and their Admin CMS. Apply it before deploying the matching backend and frontend.
Migration 0070 adds server-enforced 15-minute Admin session inactivity expiration. Apply it before deploying the matching backend.
Migration 0071 adds persistent Admin notification read state and the bulk mark-as-read endpoint. Apply it before deploying the matching backend.
Migration 0072 adds the original Emergency Department occupied-bed field. Migration 0073 moves the live count source to the private Google Sheets sync table; the old column remains unused for compatibility.
Migration 0073 adds the latest-count-only private state table used by the Google Sheets ER occupancy integration. Apply it before deploying that integration.
Migration 0074 creates the Medical Activities system, encrypted patient registration storage, and capacity-safe approval function. Migration 0075 changes medical activity registrations to permanent retention, protects existing and future rows from expiration, and disables the old purge RPC. Apply 0075 before deploying the matching backend and frontend. The server-only `MEDICAL_DATA_ENCRYPTION_KEY` must still be configured before patient records can be stored.
Migration 0076 grants the backend permission to delete medical activities. Migration 0077 changes the activity-to-registration foreign key to `ON DELETE CASCADE`. Deleting an activity then permanently deletes all linked registration records; the Admin UI warns and requires confirmation. Apply 0076–0077 before deploying that delete behavior.
Migration 0078 adds encrypted name-part fields for patient registrations. Apply it before deploying the matching backend and frontend; existing full names remain available and are not rewritten.
Migration 0079 rejects exact duplicate active registrations (same activity, normalized full name, date of birth, and normalized contact number) at the database level as well as in the API. Declined or cancelled registrations do not block a retry. If migration 0079 reports existing active duplicates, resolve those records before retrying it.
Migration 0065 deletes all legacy Contact Messages from the active database and drops the unused `contact_messages` table; apply it after deploying the email-only Contact flow. Supabase-managed backups may retain older database snapshots until their configured retention period expires.
Org chart image uploads allow up to 25 MB by default; Supabase Storage and the API hosting provider must also allow uploads of that size.

Re-running the file will error on `CREATE TABLE` (tables already
exist) — that's expected, it's not designed to be idempotent yet.

### Updating an existing database

For later schema changes, run only the new numbered migration in the
Supabase SQL Editor. For an existing database, add the structured Key
Officials profiles by running
[`migrations/0010_key_official_profiles.sql`](migrations/0010_key_official_profiles.sql).
For uploaded News, Updates, and Events cover images, run
[`migrations/0067_public_content_images.sql`](migrations/0067_public_content_images.sql).
For grouped Radiology services and their Admin CMS, run
[`migrations/0069_radiology_service_groups.sql`](migrations/0069_radiology_service_groups.sql).
For server-enforced Admin session inactivity expiration, run
[`migrations/0070_admin_session_idle_expiration.sql`](migrations/0070_admin_session_idle_expiration.sql).
For Admin notification read state and bulk mark-as-read, run
[`migrations/0071_admin_notification_read_state.sql`](migrations/0071_admin_notification_read_state.sql).
For Emergency Department bed occupancy status, run
[`migrations/0072_emergency_department_bed_occupancy.sql`](migrations/0072_emergency_department_bed_occupancy.sql).
For count-only Google Sheets ER occupancy sync, run
[`migrations/0073_er_sheet_occupancy_sync.sql`](migrations/0073_er_sheet_occupancy_sync.sql).
For the Hospital History background image field, run
[`migrations/0012_hospital_history_cover_image.sql`](migrations/0012_hospital_history_cover_image.sql).
For the Trainings public page and Admin Console manager, run
[`migrations/0013_trainings.sql`](migrations/0013_trainings.sql).
For Contact form submissions and the private Admin inbox, run
[`migrations/0014_contact_messages.sql`](migrations/0014_contact_messages.sql).
For separate last, first, middle, and extension fields on Contact messages, run
[`migrations/0015_contact_message_name_parts.sql`](migrations/0015_contact_message_name_parts.sql).
For optional email and cellphone contact details on Contact messages, run
[`migrations/0018_contact_message_phone_or_email.sql`](migrations/0018_contact_message_phone_or_email.sql).
For admin activity and authentication audit history, run
[`migrations/0016_audit_logs.sql`](migrations/0016_audit_logs.sql).
For separate official position titles on department-head profiles, run
[`migrations/0017_key_official_positions.sql`](migrations/0017_key_official_positions.sql).
For the editable Rate and Fees CMS, run
[`migrations/0019_rate_fee_items.sql`](migrations/0019_rate_fee_items.sql).
To preload the provided Pharmacy, Dental, HIMD, Laboratory, and Radiology rates, run
[`migrations/0020_seed_rate_fee_items.sql`](migrations/0020_seed_rate_fee_items.sql).
For the editable Out-Patient Department page and clinic schedule, run
[`migrations/0021_opd_content.sql`](migrations/0021_opd_content.sql).
For the OPD image gallery, run
[`migrations/0022_opd_image_gallery.sql`](migrations/0022_opd_image_gallery.sql).
For the separate OPD organizational chart image, run
[`migrations/0023_opd_organizational_chart_image.sql`](migrations/0023_opd_organizational_chart_image.sql).
For the editable Radiology page and image gallery, run
[`migrations/0024_radiology_content.sql`](migrations/0024_radiology_content.sql).
For the separate Radiology organizational chart, run
[`migrations/0025_radiology_organizational_chart.sql`](migrations/0025_radiology_organizational_chart.sql).
For the Dental Department page and CMS, run
[`migrations/0028_dental_content.sql`](migrations/0028_dental_content.sql).
For the Medical Social Service Department page and CMS, run
[`migrations/0030_medical_social_service_content.sql`](migrations/0030_medical_social_service_content.sql).
For the Nutrition and Dietetics Department page and CMS, run
[`migrations/0031_nutrition_and_dietetics_content.sql`](migrations/0031_nutrition_and_dietetics_content.sql).
For the Pharmacy Department page and CMS, run
[`migrations/0032_pharmacy_content.sql`](migrations/0032_pharmacy_content.sql).
For the Pathology and Laboratories page and CMS, run
[`migrations/0033_pathology_laboratories_content.sql`](migrations/0033_pathology_laboratories_content.sql).
For the Nursing Service page and CMS, run
[`migrations/0034_nursing_service_content.sql`](migrations/0034_nursing_service_content.sql).
For the Health Information Management Department tabs and CMS, run
[`migrations/0035_himd_content.sql`](migrations/0035_himd_content.sql).
For the Billing and Claims tabs and CMS, run
[`migrations/0036_billing_claims_content.sql`](migrations/0036_billing_claims_content.sql).
For the General Medicine public page and Admin CMS, run
[`migrations/0037_general_medicine_content.sql`](migrations/0037_general_medicine_content.sql).
For the Obstetrics and Gynecology public page and Admin CMS, run
[`migrations/0038_obstetrics_and_gynecology_content.sql`](migrations/0038_obstetrics_and_gynecology_content.sql).
For the Pediatrics public page and Admin CMS, run
[`migrations/0039_pediatrics_content.sql`](migrations/0039_pediatrics_content.sql).
To permanently remove legacy Services records and drop the Services table, run
[`migrations/0040_drop_services.sql`](migrations/0040_drop_services.sql).
To move existing HIMD slideshow photos into one shared gallery and update the
HIMD CMS/API, run
[`migrations/0041_himd_shared_slideshow.sql`](migrations/0041_himd_shared_slideshow.sql).
For contact-message triage and editable public FAQs, run
[`migrations/0042_contact_triage.sql`](migrations/0042_contact_triage.sql).
For editor change approval requests and their private upload staging bucket, run
[`migrations/0043_admin_change_requests.sql`](migrations/0043_admin_change_requests.sql).
For optional external URLs on News preview cards, run
[`migrations/0044_news_external_url.sql`](migrations/0044_news_external_url.sql).
For optional external URLs on event cards, run
[`migrations/0045_events_external_url.sql`](migrations/0045_events_external_url.sql).
For shared announcement and event preview content, run
[`migrations/0046_shared_update_content.sql`](migrations/0046_shared_update_content.sql).
For manually selected public dates on news and updates, run
[`migrations/0047_content_display_dates.sql`](migrations/0047_content_display_dates.sql).
For the homepage photo gallery, run
[`migrations/0048_homepage_gallery.sql`](migrations/0048_homepage_gallery.sql).
For the Key Officials header slideshow, run
[`migrations/0049_key_officials_slideshow.sql`](migrations/0049_key_officials_slideshow.sql).
For the Citizen's Charter header slideshow, run
[`migrations/0050_citizens_charter_slideshow.sql`](migrations/0050_citizens_charter_slideshow.sql).
For the HIM Service official email field, run
[`migrations/0052_him_service_official_email.sql`](migrations/0052_him_service_official_email.sql).
For the supplied laboratory and send-out laboratory prices, run
[`migrations/0053_laboratory_pricelist.sql`](migrations/0053_laboratory_pricelist.sql).
If migration 0053 was already run with the dated section label, run
[`migrations/0054_rename_laboratory_rate_section.sql`](migrations/0054_rename_laboratory_rate_section.sql).
For the Rate and Fees header slideshow, run
[`migrations/0055_rate_fees_slideshow.sql`](migrations/0055_rate_fees_slideshow.sql).
For required staff MFA, persistent progressive login cooldowns, and database row-change audit records, run
[`migrations/0056_security_hardening.sql`](migrations/0056_security_hardening.sql).
For immutable staff roles and database-side prevention of additional Admin accounts, run
[`migrations/0057_immutable_staff_roles.sql`](migrations/0057_immutable_staff_roles.sql).
For append-only request/database audit history, R2 archive retries, and security-alert storage, run
[`migrations/0058_protected_audit_monitoring.sql`](migrations/0058_protected_audit_monitoring.sql).
For a fresh authenticator-code check before staff account updates, run
[`migrations/0059_staff_update_mfa_step_up.sql`](migrations/0059_staff_update_mfa_step_up.sql).
For escalating database-backed cooldowns on login/MFA, password-reset, and contact-form attempts, run
[`migrations/0060_progressive_request_cooldowns.sql`](migrations/0060_progressive_request_cooldowns.sql).
To remove the discontinued Family and Community Medicine feature and its database content, run
[`migrations/0051_remove_family_community_medicine.sql`](migrations/0051_remove_family_community_medicine.sql).

Migration 0056 requires all Admin and Editor accounts to enroll in authenticator-app TOTP on their next sign-in. It stores encrypted TOTP secrets and hashed, single-use recovery codes. Keep `SESSION_SECRET` stable: rotating it makes enrolled TOTP secrets unreadable and requires operator recovery and re-enrollment. If a staff member loses both the authenticator and all recovery codes, verify their identity out-of-band, then use the Supabase SQL Editor to disable MFA and revoke their sessions:

```sql
UPDATE public.admin_users
SET mfa_enabled = false, mfa_secret_encrypted = NULL, mfa_last_counter = 0
WHERE id = '<verified-admin-user-uuid>';

DELETE FROM public.admin_mfa_recovery_codes
WHERE admin_user_id = '<verified-admin-user-uuid>';

UPDATE public.sessions
SET revoked_at = now()
WHERE admin_user_id = '<verified-admin-user-uuid>' AND revoked_at IS NULL;
```

Editors can now be reset from the Users page by an Admin; this signs the Editor out and requires authenticator setup at the next sign-in.

Database row audit logs contain table, operation, primary-key identity, database role, and changed column names only; they do not store row values or contact-message contents. Existing public tables are covered when migration 0056 is applied. Any future public table must attach `public.audit_public_table_change()` to its `INSERT`, `UPDATE`, and `DELETE` operations in its migration.

Migration 0058 blocks update, delete, and truncate operations on both audit tables for the application, and retains staff IDs in historical request logs when a staff account is removed. New request and database audit events enter a durable archive queue in the same database transaction. Configure all four `R2_*` variables in `backend/.env` to send one checksummed JSON object per event to a private Cloudflare R2 bucket; failed uploads retry with backoff. R2's documented S3 compatibility does not support Object Lock, so this is a separate archive with conditional no-overwrite writes, not a WORM guarantee. Use a dedicated bucket/account and restrict who can access its credentials. Admin notifications show when archiving is disabled or the queue has pending events.

In production, the backend refuses to start unless password-reset/security-alert SMTP, contact SMTP, Turnstile, HTTPS CORS/frontend origins, and an explicit trusted-proxy hop count are configured. Configure these values in the backend host's secret environment settings; do not commit credentials. The Cloudflare R2 audit archive is optional until provisioned: when all four `R2_*` values are blank, archive delivery stays disabled and queued events remain in the database; setting any R2 value requires all four. The Admin security view reports whether archive delivery is enabled and how many events are pending. For local development, the production-only checks are not applied.

Admin sessions expire after 15 minutes without real user interaction and retain the existing 8-hour absolute lifetime. Apply migration 0070 before deploying the matching backend. The frontend refreshes the session only after user input; background notification polling does not extend the idle timer.

The backend creates an Admin-only in-app alert after at least five failed login/MFA events or ten denied admin API requests (HTTP 401/403) from the same IP in a rolling 15-minute window. Email alerts use the Gmail SMTP settings above and go to active Admin accounts. If SMTP is missing or delivery fails, the email stays queued for retry; the in-app alert remains available. These thresholds are review signals, not proof of an attack. Audit History separates failed login/MFA, HTTP 401, HTTP 403, other 4xx, and 5xx counts.

Migration 0059 requires a fresh 6-digit authenticator code on every staff account update (including status changes). The API verifies the code and atomically consumes its TOTP time step, so the same code cannot be replayed. The Admin edit form asks for the code on each save; status-toggle requests also prompt for it.

Migration 0060 sets progressive cooldowns: five failed login/MFA checks trigger a 1-minute lock; each next group of five failures raises it to 5 minutes, then 15 minutes, 30 minutes, and doubling thereafter up to 24 hours. The sixth password-reset request in 15 minutes or second contact submission in five minutes triggers its first 1-minute lock, followed by 5 minutes, 15 minutes, then increasing cooldowns. Levels reset after 24 hours without a recorded attempt. The password-reset/contact counters are database-backed and keyed by HMAC hashes of account/IP identifiers. The general API cap remains fixed at 100 requests per minute because it also covers normal API activity.

Migration 0061 clears the stored login/MFA failure counts and active locks for all accounts in that Supabase project. Use it once, after 0060, only when old lockouts are still active; it does not change passwords, MFA enrollment, sessions, or the progressive cooldown policy. Do not re-run it after new attempts have accumulated, because it clears those counters and locks too.

Migration 0062 adds `requester_read_at` to editor change requests. It is required for the notification center to show rejected proposals as unread to their requester and to persist when they mark them as read. Admins see pending proposals and the broader security/contact notification summary; Editors see only rejection notices for their own requests.

The backend derives the role for each request from the active `admin_users` row associated with the opaque server-side session. Request bodies cannot set a role; staff create/update schemas reject unknown fields, and staff creation always writes `editor`. The database also prevents role changes and prevents creating a second Admin. The initial Admin is provisioned by the one-time seed script when no Admin exists. Role changes after deployment require a separately reviewed operator action in the Supabase SQL Editor; do not add a role field to the public API.
For the Emergency Department CMS and organizational chart, run
[`migrations/0026_emergency_department_content.sql`](migrations/0026_emergency_department_content.sql).
For the Hospital History image gallery and header slideshow, run
[`migrations/0027_hospital_history_image_gallery.sql`](migrations/0027_hospital_history_image_gallery.sql).
To add the Mandate page to an existing database, run
[`migrations/0008_mandate_page.sql`](migrations/0008_mandate_page.sql).
To rename the Core Values page record to Service Pledge, run
[`migrations/0007_service_pledge_page.sql`](migrations/0007_service_pledge_page.sql).
To add the Hospital Development Plan document category to an existing
database, run
[`migrations/0006_documents_development_plan.sql`](migrations/0006_documents_development_plan.sql).
To add the Patient Rights document category to an existing database,
run
[`migrations/0009_documents_patient_rights.sql`](migrations/0009_documents_patient_rights.sql).
To enable Citizen's Charter PDF uploads, run
[`migrations/0003_documents_citizens_charter.sql`](migrations/0003_documents_citizens_charter.sql).
For separate staff name fields, a single-admin limit, and email OTP password
reset, run
[`migrations/0011_staff_names_single_admin_password_reset.sql`](migrations/0011_staff_names_single_admin_password_reset.sql).
Do not rerun the initial schema on an existing project.

## 3. Configure your local backend

```
cd backend
cp .env.example .env
```
Fill in `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` from step 1.

## 4. Seed the admin account

For Gmail password-reset emails, enable 2-Step Verification on the sending
Google account, create an App Password, and add to `backend/.env`:
```
GMAIL_SMTP_USER=your-sending-account@gmail.com
GMAIL_SMTP_APP_PASSWORD=your-16-character-app-password
PASSWORD_RESET_EMAIL_FROM=Casiguran District Hospital <your-sending-account@gmail.com>
```
Never use your normal Gmail password or commit these values.
```
ADMIN_SEED_EMAIL=you@example.com
ADMIN_SEED_PASSWORD=choose-a-real-password-12-chars-min
ADMIN_SEED_FIRST_NAME=Your first name
ADMIN_SEED_MIDDLE_NAME=
ADMIN_SEED_LAST_NAME=Your last name
ADMIN_SEED_NAME_EXTENSION=
```

Then:
```
npm run seed:admin
```

This bcrypt-hashes the password (plaintext is never sent to the
database or stored anywhere) and creates/updates the `admin_users` row.
Running it again with the same email safely updates that same account
instead of creating a duplicate.

A successful run also confirms Express can actually reach your
Supabase database — if you see the "Connectivity confirmed" message,
this increment is done.

Editor accounts are created through the admin Users page; that screen
cannot create or promote another admin.
