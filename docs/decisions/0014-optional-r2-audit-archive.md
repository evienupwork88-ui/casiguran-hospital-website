# 0014 - Optional R2 Audit Archive Until Provisioned

Date: 2026-12-03
Status: Accepted

## Context

Production startup previously required Cloudflare R2 credentials even when the
hospital had not provisioned an archive bucket. This blocked unrelated backend
features, including the ER occupancy integration.

## Decision

- Allow production startup when all four R2 settings are blank.
- Keep audit archive delivery disabled and emit the existing startup warning
  while R2 is unconfigured; retain queued archive events in the database.
- Continue reporting archive availability and pending events in Admin security
  monitoring.
- Reject partial R2 configuration. Once any R2 setting is provided, require
  all four settings before startup.

## Consequences

Request and database audit records remain in the application's audit tables and
archive outbox but are not copied to the off-database archive until R2 is
configured. Provision a private bucket and all four R2 settings to enable
delivery. Other production requirements, including email, Turnstile, CORS, and
trusted proxy configuration, remain unchanged.
