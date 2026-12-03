# 0012 - Emergency Department Bed Occupancy

Date: 2026-12-01
Status: Accepted

## Context

Casiguran District Hospital's Emergency Department has three beds and needs a
public operational status indicator that staff can update through the CMS.

## Decision

- Store the staff-reported occupied-bed count on the Emergency Department
  content row and validate it as a non-negative integer.
- Admins and Editors can update only this operational count through a
  CSRF-protected endpoint; changes apply immediately instead of entering the
  general Editor content approval queue.
- Display green for 0–1 occupied beds, yellow for 2, and red with a
  reduced-motion-aware pulse for 3 or more.
- Refresh the public count every 30 seconds and state that it is staff-reported.

## Consequences

Migration 0072 is required before deploying the matching backend and frontend.
The existing database audit trigger records the operator and changed column.

Superseded for the occupancy data source by
[decision 0013](0013-google-sheets-er-occupancy-sync.md); the public status
thresholds and 30-second page refresh remain in effect.
