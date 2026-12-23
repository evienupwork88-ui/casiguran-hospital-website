# 0013 - Google Sheets ER Occupancy Sync

Date: 2026-12-03
Status: Accepted

## Context

ER staff record patient arrival and exit information in a restricted Google
Sheet. The public website needs the current occupied-bed count without exposing
patient identities or other patient information.

## Decision

- Use a Google Apps Script bound to the existing Sheet; do not connect the
  public website directly to Google Sheets.
- Read only the header row and the four ER arrival/exit date/time columns.
- Count a row as active when both arrival fields are present and both exit
  fields are not yet present.
- Send only the integer count to a secret-protected backend endpoint.
- Store only the latest count and sync timestamp in a private, RLS-enabled
  table. Do not store sheet rows or patient identifiers in the website.
- Sync on relevant edits and reconcile every minute. The website polls every
  30 seconds and shows no count when the last successful sync is older than
  three minutes.
- Remove the CMS manual occupancy control. Keep the existing green/yellow/red
  thresholds and public presentation.

## Consequences

Migration 0073 and `ER_OCCUPANCY_SYNC_SECRET` are required for deployment.
The Sheet owner must add the provided Apps Script to the restricted Sheet,
store the matching secret in Script Properties, and authorize its triggers.
Without that setup, the public occupancy state remains unavailable.
