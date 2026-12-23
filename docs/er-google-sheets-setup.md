# ER Google Sheets occupancy sync setup

The website receives only the current count of active ER rows. It does not
receive patient names, diagnoses, contact details, or the Sheet itself.

## Counting rule

The Apps Script finds the tab containing these exact headers:

- `ER ARRIVAL DATE`
- `ER ARRIVAL TIME`
- `ER EXIT DATE`
- `ER EXIT TIME`

A row counts as active when both arrival fields are filled and both exit fields
are not yet filled. It reads only those four data columns after inspecting the
header row; it does not read other patient fields.

## Backend setup

1. Apply [`0073_er_sheet_occupancy_sync.sql`](../backend/db/migrations/0073_er_sheet_occupancy_sync.sql)
   in the Supabase SQL Editor after migration 0072.
2. Generate a unique secret with at least 32 random characters:

   ```powershell
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```

3. Set `ER_OCCUPANCY_SYNC_SECRET` to that value in the backend deployment
   environment. Never set it in a `NEXT_PUBLIC_*` variable or commit it.
4. Deploy the backend and frontend.

Until the secret and Sheet script are configured, or if sync stops for more
than three minutes, the public page shows occupancy as unavailable rather than
displaying a stale count.

## Google Apps Script setup

1. Open the restricted ER Google Sheet and use **Extensions → Apps Script**.
2. Copy the contents of
   [`google-sheets-er-occupancy.gs`](../backend/scripts/google-sheets-er-occupancy.gs)
   into the bound Apps Script project and save.
3. In **Project Settings → Script Properties**, add:
   - `ER_OCCUPANCY_API_URL`: `https://<backend-host>/api/integrations/emergency-department/occupancy`
   - `ER_OCCUPANCY_SYNC_SECRET`: the same secret configured on the backend
4. Run `installErOccupancyTriggers` once as the Sheet owner and approve the
   requested Google permissions. This installs an edit trigger and a
   one-minute reconciliation trigger, then sends the initial count.
5. Confirm the public Emergency Department page shows a count. Keep the Sheet
   restricted to authorized hospital staff; do not enable public link access.
   Restrict Apps Script project editors too, because they can access the stored
   sync secret.

Edits to arrival/exit fields trigger a sync. A scheduled reconciliation runs
every minute; the website itself polls every 30 seconds. The one-minute
reconciliation is best-effort, not a real-time guarantee. The CMS no longer
has a manual occupancy count.
