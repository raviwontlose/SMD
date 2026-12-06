# SEVARTHI – Programme & Venue Management System

Production web application for scheduling programmes (Projector Shows and APT Satsangs), allocating Sevarthis and AV Kits, recording post-programme attendance reports, and providing management with a live analytics dashboard.

## Architecture Overview

- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS, Lucide React (`HashRouter` for GitHub Pages subpath compatibility).
- **Backend**: Google Apps Script Web App (`gas/Code.gs`) using `LockService` for concurrent writes, `PropertiesService` for `SESSION_SECRET`, `CacheService` for dashboard aggregation caching (invalidated on every write), and `text/plain` POST requests to avoid CORS preflight.
- **Database**: Private Google Sheet with 17 entity worksheets (never accessed directly from the browser).
- **Local Preview & Testing**: `simulator/gasRuntime.ts` executes the exact `gas/Code.gs` file inside a faithful Node `vm` sandbox implementing `SpreadsheetApp`, `LockService`, `PropertiesService`, `CacheService`, and `Utilities`.

---

## AV Kit Utilisation Formula

The Management Dashboard separates **Allocation Count** from **Utilisation Rate (%)**:

- **Allocation Count**: Total number of active (`Reserved` or `Confirmed`) bookings assigned to an AV Kit within the active filter window.
- **Distinct Period Days**: Number of calendar days in the selected filter range (`dateTo - dateFrom + 1`), or distinct active booking dates when `All Time` is selected.
- **Kit Utilisation Rate (%)**:
  $$\text{Utilisation Rate (\%)} = \min\left(100,\ \frac{\text{Unique Active Days Kit Was Assigned}}{\text{Distinct Period Days}} \times 100\right)$$
- **Overall AV Fleet Utilisation (%)**:
  $$\text{Overall Utilisation (\%)} = \min\left(100,\ \frac{\sum \text{Active Days Used Across Active Kits}}{\text{Active Kits Count} \times \text{Distinct Period Days}} \times 100\right)$$

---

## Backend Setup (Google Sheets + Google Apps Script)

1. **Create the Google Sheet**
   - Create a new private Google Spreadsheet in Google Drive (e.g., `SEVARTHI Production DB`).
   - Do **not** share this sheet publicly; operators interact strictly through the web app.

2. **Add the Apps Script Backend**
   - In the Google Sheet, click **Extensions → Apps Script**.
   - Replace the contents of `Code.gs` with the complete contents of [`gas/Code.gs`](gas/Code.gs).
   - Save the project (e.g., `SEVARTHI Backend`).

3. **Initialize All 17 Worksheets (`setupSheets`)**
   - In the Apps Script editor toolbar, select the function `setupSheets` and click **Run**.
   - Grant spreadsheet permissions when prompted.
   - Re-running `setupSheets` at any time safely adds missing sheets or new columns without deleting or overwriting existing data.

4. **Create the First Admin Account**
   - Option A (Apps Script Editor): Edit a temporary runner or call `createFirstAdmin('Admin Name', 'admin', 'admin@example.org', 'StrongPassword123')` from the Apps Script editor.
   - Option B (Web App First-Run UI): Leave `Users` empty, deploy the frontend, and use the First-Run Administrator Setup screen on first visit. Once one user exists, bootstrap is permanently locked.

5. **Deploy as Web App**
   - Click **Deploy → New deployment**.
   - Select **Type: Web app**.
   - Set **Execute as**: `Me` (the spreadsheet owner).
   - Set **Who has access**: `Anyone` (authentication and role checks are enforced server-side via HMAC-signed 12-hour tokens on every protected action).
   - Click **Deploy** and copy the resulting **`/exec`** Web App URL.

---

## Frontend Deployment (GitHub Pages)

1. Push this repository to GitHub with default branch `main`.
2. In GitHub Repository **Settings → Pages**, set **Source** to **GitHub Actions**.
3. In **Settings → Secrets and variables → Actions → Variables**, add:
   - `VITE_APPS_SCRIPT_URL`: Your copied Apps Script `/exec` URL.
   - `VITE_BASE_PATH`: `/<your-repo-name>/` (include leading and trailing slash).
   - **Never** store signing secrets or passwords in GitHub variables or source files.
4. Push to `main` (or trigger **Actions → Deploy SEVARTHI to GitHub Pages → Run workflow**).
5. The workflow runs `npm ci`, `npm run typecheck`, `npm test`, `npm run build`, and deploys `./dist` to GitHub Pages.

---

## Updating the Backend

1. Update `Code.gs` in Extensions → Apps Script.
2. Run `setupSheets()` if new schema columns were added.
3. Click **Deploy → Manage deployments → Edit (pencil icon) → Version: New version → Deploy** so the existing `/exec` URL serves the updated code.

---

## Backups & Troubleshooting

- **Backups**: Use Google Drive version history (**File → Version history**) or export periodic `.xlsx` snapshots of the Google Sheet.
- **CORS Errors**: Ensure all frontend requests use `Content-Type: text/plain;charset=utf-8` POST (handled automatically in `src/services/api.ts`) and that the Web App deployment has **Who has access: Anyone**.
- **Lock Contention**: Concurrent writes wait up to 15 seconds on `LockService.getScriptLock()`; retryable `CONCURRENCY_LOCK` messages never corrupt sheet rows.
- **Account Locked**: 5 wrong passwords lock the account for 15 minutes in `LoginAttempts`. Wait 15 minutes or have an Admin reset the password.

---

## Local Development & Verification

```bash
npm install
npm run typecheck
npm test
npm run dev
```

### Manual Deployment Verification Checklist

- [ ] `setupSheets()` ran cleanly and created all 17 worksheets in Google Sheets.
- [ ] `SESSION_SECRET` exists in **Project Settings → Script Properties**.
- [ ] First Admin created via `createFirstAdmin` or first-run UI.
- [ ] `VITE_APPS_SCRIPT_URL` and `VITE_BASE_PATH` configured in GitHub Actions Variables.
- [ ] GitHub Pages build succeeds and loads cleanly on deep hash routes (`/#/dashboard`).
- [ ] Run live smoke-test script against your deployed `/exec` URL:
  ```bash
  APPS_SCRIPT_URL="https://script.google.com/macros/s/.../exec" ADMIN_USER="admin" ADMIN_PASS="YourPassword" node scripts/smoke-test.mjs
  ```
