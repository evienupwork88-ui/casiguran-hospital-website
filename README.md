# Casiguran District Hospital Website

## Overview

This repository contains the public Casiguran District Hospital website,
an authenticated Admin CMS, and the Express API used by both. Public
pages cover hospital information and services, news, announcements,
events, trainings, documents, and other site content. Authorized Admin
and Editor accounts manage supported content through the CMS.

The frontend is built with Next.js, React, TypeScript, and Tailwind CSS.
The backend is a Node.js/Express TypeScript API; it uses Supabase
PostgreSQL and Storage. Authentication uses bcrypt password hashes and
Express-managed cookie sessions, with role checks, MFA, and CSRF
protection.

See [`docs/blueprint.md`](docs/blueprint.md) for architecture and
[`backend/db/README.md`](backend/db/README.md) for database setup and
migrations. SQL migrations are applied to a Supabase project separately;
this README does not imply they have been applied to a particular
environment.

## Medical Activity Registrations

The public site accepts registrations for medical activities, and
authorized staff can review them in the Admin CMS. Sensitive patient
fields are encrypted with AES-256-GCM using the server-only
`MEDICAL_DATA_ENCRYPTION_KEY`.

Registration records do not expire and are not automatically purged.
Deleting a medical activity as an Admin permanently deletes its linked
registrations from the active database. Configured backups may retain
copies until their retention period expires.

## Emergency Department Occupancy Sync

The bound Google Apps Script reads only the `ER ARRIVAL DATE`,
`ER ARRIVAL TIME`, `ER EXIT DATE`, and `ER EXIT TIME` columns. It
calculates the active bed count and sends only that count to the backend
as `{ "occupiedBeds": <BED_COUNT> }`, authenticated with a bearer secret.
Patient names and other sheet fields are not sent to or stored by the
website. The backend stores the count and sync timestamp; the public
occupancy endpoint returns unavailable when the sync is older than three
minutes.

See [`docs/er-google-sheets-setup.md`](docs/er-google-sheets-setup.md)
for setup instructions.

## Project Structure

```text
frontend/                 Next.js public website and Admin CMS
backend/src/              Express API
backend/db/migrations/    Supabase SQL migrations
backend/scripts/           Google Apps Script for ER occupancy sync
backend/test/              Backend node:test tests
docs/                      Blueprint, setup guides, and decisions
```

## Running Locally

Use separate terminals for the backend and frontend. Create local
environment files from the examples; replace every placeholder with
values for your own development environment. Never commit `.env` or
`.env.local`.

Backend required settings include `SUPABASE_URL`,
`SUPABASE_SERVICE_ROLE_KEY`, and `SESSION_SECRET`. Configure
`MEDICAL_DATA_ENCRYPTION_KEY` before enabling patient registration.
Configure `ER_OCCUPANCY_SYNC_SECRET` to enable the Sheets integration.
Production also requires the additional settings documented in
[`backend/.env.example`](backend/.env.example).

Example placeholder names only (these are not usable credentials):

```dotenv
SUPABASE_URL=<YOUR_SUPABASE_PROJECT_URL>
SUPABASE_SERVICE_ROLE_KEY=<YOUR_SERVER_ONLY_SERVICE_ROLE_KEY>
SESSION_SECRET=<YOUR_GENERATED_SESSION_SECRET>
MEDICAL_DATA_ENCRYPTION_KEY=<YOUR_BASE64_32_BYTE_KEY>
ER_OCCUPANCY_SYNC_SECRET=<YOUR_RANDOM_SECRET_AT_LEAST_32_CHARACTERS>
```

**Backend**

```powershell
cd backend
npm install
Copy-Item .env.example .env
# Replace the placeholders with required local values.
npm run dev
```

Run the backend tests from `backend/` with:

```powershell
npm test
```

The tests use fake environment values and mocked Supabase responses; they
do not require access to a live database.

**Frontend**

```powershell
cd frontend
npm install
Copy-Item .env.local.example .env.local
# Replace placeholders and set the local backend URL.
npm run dev
```

The examples are in [`backend/.env.example`](backend/.env.example) and
[`frontend/.env.local.example`](frontend/.env.local.example).
