# 0010 - Server-Enforced Admin Session Idle Timeout

Date: 2026-11-20
Status: Accepted

## Context

Admin sessions previously had an 8-hour absolute lifetime but did not expire
when a staff member left an authenticated page idle. Background notification
polling must not keep an unattended session alive.

## Decision

- Expire verified Admin sessions after 15 minutes without user interaction.
- Keep the existing 8-hour absolute lifetime as an independent upper bound.
- Track activity server-side and require CSRF protection for activity heartbeats.
- Send heartbeats only after actual UI input; background polling does not count.
- Refresh browser cookies only within the remaining absolute lifetime.

## Consequences

Migration 0070 must be applied before deploying the backend code. Admins who
leave the page idle must sign in again; actively used sessions continue until
the 8-hour absolute limit.
