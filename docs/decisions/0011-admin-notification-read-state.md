# 0011 - Admin Notification Read State

Date: 2026-11-18
Status: Accepted

## Context

The notification badge counted pending Admin approvals and recent security
alerts, but opening the notification bell did not clear it. Security alert
history is immutable, and pending approvals must remain available until acted
on.

## Decision

- Persist an Admin read-through timestamp separately from approval and security
  alert records.
- Count only approval requests and security alerts created after that timestamp
  in the Admin badge.
- Keep pending approvals visible and actionable after they are read.
- Reuse each Editor's existing rejection `requester_read_at` state for bulk
  mark-as-read.
- Mark notifications read when the bell opens and provide a bulk action in the
  Notification Center.

## Consequences

Migration 0071 is required before deploying the matching backend.
