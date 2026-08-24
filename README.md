# CMMS — Computerized Maintenance Management System

A web-based CMMS replacing a legacy PHP/CodeIgniter application, built for a manufacturing plant's maintenance, quality, procurement, and compliance operations.

- **Frontend**: React 19 + Vite + TypeScript + Tailwind CSS (hand-built components, no UI kit)
- **Backend**: Node.js + Express + `mssql`
- **Database**: SQL Server Express (`SMRC_CMMS_DB_20221029`) — the client's real production data (160 employees, 289 equipment records, thousands of transactional rows across breakdowns, scheduling, run hours, etc.)
- **Auth**: JWT (8h expiry) + bcrypt, with a full role-based page-access-control layer (see [Access Control](#access-control-rbac) below)

For the detailed, chronological build log — every decision, bug found, live-data check, and reference-controller comparison behind everything below — see **[development-plan.md](development-plan.md)**. This file is the higher-level map; that one is the full record.

## Getting Started

**Backend**
```
cd backend
npm install
# create a .env file with:
#   PORT=5000
#   DB_SERVER=<your SQL Server instance>
#   DB_USER=... / DB_PASSWORD=...
#   DB_NAME=SMRC_CMMS_DB_20221029
#   JWT_SECRET=... / JWT_EXPIRES_IN=8h
npm start        # http://localhost:5000, GET /health to verify
```

**Frontend**
```
cd frontend
npm install
npm run dev       # http://localhost:5173
npm run build     # production build (tsc -b && vite build)
```

## Project Structure
```
backend/
  routes/          one file per resource (mirrors the pages below)
  uploads/          local disk storage for document/attachment uploads
  server.js        route mounting, auth middleware, DB pool config
frontend/src/
  pages/           one page component per screen
  components/       shared UI (Dialog, Pagination, DocumentManager, dashboards, execution-manager popups, etc.)
  hooks/           usePagination, useAccess, useSortableData, useDocumentCounts
  lib/api.ts       apiFetch — JWT header injection, 401 handling, FormData passthrough
development-plan.md  full chronological build log (read this for "why", not just "what")
```

## Features Implemented

Almost every screen follows the same shape: a searchable/paginated grid (row-count selector: 10/25/50/100), a create/edit popup, a Filter popup where the data supports it, and — for master data — an Active/Inactive toggle instead of hard delete. Transactional "register" screens (Audit, AMC, LORR, PokaYoke, PR-PO, Repairs) additionally follow a **root page in the sidebar, with setup/sub-masters reached via a "Setup" button** rather than their own nav slots.

### Identity, Access & Core Org Structure
- **Login** (JWT + bcrypt, transparent migration from legacy plaintext passwords on first login)
- **Company / Plant / Department / Sub-Department** masters, with Plant → Department/Shift drill-down
- **Employee Master** — full HR record (department/sub-dept/cell/grade/designation/category, plant, skill, station, reporting-to manager, CTC, OT type), document uploads, and a direct **Role** assignment field
- **Shift, Grade, Designation, Category, Skill, Station** masters
- **Role-Based Access Control** (see dedicated section below) — roles, per-role per-page permissions, employee-role assignment, and real route-level enforcement

### Equipment & Asset Management
- **Equipment Master** — full spec/classification form, sub-unit & criticality-matrix multi-select (kept in sync with both the legacy CSV columns and the real junction tables), document uploads, checklist assignment
- Equipment Type, Group, Sub-Units, Criticality Master, Location Master, Equipment Parameters + Parameter Configuration, Spares Configuration (equipment → spare item mapping)
- **Document Management System** — generic, reusable across Employee / Equipment / Material: category-scoped upload (PDF/DOC/DOCX, 20MB cap), auto-generated reference numbers, authenticated download, delete

### Vendor & Material
- **Vendor Master** + Type/Category/Rating, with Country→State→City cascading address
- **Vendor-Item Mapping** — popup grid reachable from both Item and Vendor masters, full CRUD with Active/Inactive, **overlap/duplicate validation on validity dates**, and configured-count badges on both parent grids
- **Material Master** (Item Master) — ~2,200 real items, server-side search, inspection/shelf-life fields, packaging/storage instructions, item photograph upload, ERP System Code (renamed label, same underlying field)
- Colour, Class, Type, Group, Category, UOM, Transaction Type, Storage Location masters
- **Material Inward / Outward** — Outward rebuilt as a spares-request-driven issuance flow (pick an approved request, validate against pending qty *and* current stock, write a real stock-ledger row) rather than generic ad-hoc issuance
- **Spares Approval** — Breakdown / Planned-Maintenance switch (two live SQL views), approve/reject queue
- **Reorder Report** — items at/below reorder level, cheapest-vendor suggestion, one-click PR creation
- **Stock Report / In-Out Report** — read-only ledger views over the material transaction table

### Sales Hierarchy
- **Customer → Program → Product → Mould**, a real 4-level hierarchy with drill-down counts at each level, plus an independent Product Type classifier

### Maintenance Core
- **Breakdown Entry** — the heaviest-used table in the system (~6,000 rows); a real 5-step lifecycle wizard (Create → Received → Attended → Handed Over → Corrective Action), each step gated on the previous one actually being saved
- **Breakdown Monitor / Schedule Follow-up** — corrective-action scheduling tied back to a specific breakdown
- **My Assignments** — personal "assigned to me" view over the scheduling table, with a status-update workflow (Attend/Complete, root cause, corrective action)
- **Planned Maintenance** (Equipment Scheduling, ~8,100 rows) — 2-step Create → Assign workflow; execution details are entered only by the assignee, from My Assignments
- **Scheduling Calendar** (all entries) / **Employee Calendar** (scoped to the logged-in user) — both a list view and a hand-built drag-and-drop month calendar
- **PM Scheduling** — header-driven occurrence generation by frequency (Daily/Weekly/Monthly/Yearly)
- **Horizontal Deployment** — fan one corrective action out across multiple equipment in a Cell in one submission
- **Run Hours** (~25,000 rows) and **KPI Target Entry** (~12,000 rows) — the two inputs behind the KPI Dashboard
- **KPI Dashboard** — Department → Sub-Department → Cell → Equipment drill-down, MTTR/MTBF/Breakdown% computed live from a SQL view, with monthly trend charts
- **Repairs Register** — 3-stage lifecycle (Register → Challan → Inward) on one screen
- **RCA (Root Cause Analysis)** — per-breakdown analysis records with an Open/Resolved/Closed/Reopen lifecycle and document uploads
- Maintenance Type, Fault Structure, Failure Type, Root Cause, RC Method masters

### Checklists & Audit
- **Checklist Master + Items** (~1,860 items), Activity Class, Checking Method masters
- **Audit Register** — Dashboard / Register / My Audit Tasks tabs; full Planned → Assigned → Execution → Documents & NCR workflow; NCR Points with a corrective-action **Task** layer (assign, resolve, close) per NCR point; 6 supporting masters (Category, Level, Type, Authority, Reference Type, Status) behind a Setup hub with breadcrumbs

### Compliance
- **LORR (Legal & Other Requirements) Register** — Dashboard / Register / My LORR Tasks tabs; Schedule/Record-Compliance workflow where the **Next Compliance Date is auto-calculated from Frequency × Interval** (not just copied from the planned date); Due-in-X-days badges; NCR Points + Task layer per compliance cycle (new tables, mirroring the Audit pattern); Category & Frequency masters
- **AMC (Annual Maintenance Contract) Register** — Renew action (auto-computed Valid-To/Next-Renewal/Pre-Alert dates), Renew button gated on actual due-date, renewal history, and document uploads

### Mistake-Proofing (PokaYoke)
- Dashboard / Register / My PokaYoke Tasks tabs
- Per-entry **Checklist Point configuration** and **Assignment** — both bulk generation (date range × frequency) and single one-off assignment
- Execution lifecycle: Attend → Checklist (answer every configured point) → Close
- Date-range filter on the My Tasks list (defaults to the current month)

### Procurement
- **PR-PO Transactions** — PR creation, Approve/Reject, PO creation from an approved PR (line items carried over, editable)
- Cost Center, Expense Category, Purchase Account, Reason, Route, Currency Exchange Rate masters

### Security & Access Administration
- **Security page** (`/admin/security`) — Roles shown as a searchable/paginated grid with an assigned-employee count; a **Permissions popup** per role (per-menu Edit/Insert/Delete/All/Active checkboxes, auto-saves); Employee ↔ Role assignment (optionally department/sub-department scoped)

## Access Control (RBAC)

This is the most consequential subsystem in the app and deserves its own callout:

- **97 real permission-gated pages**, spanning both the legacy PHP app's original 76-menu inventory and 21 new entries created for everything built this project that didn't previously have one (Audit, AMC, LORR, PokaYoke, KPI, PR-PO, Repairs, etc.)
- **Real per-route enforcement** — not just sidebar-link hiding. Every route redirects to the Dashboard if the logged-in employee's role doesn't grant it.
- An employee's permissions resolve from the **union** of two sources: their direct `Web_Application_Role_Id` (set on Employee Master) and the older department/sub-department-scoped multi-role assignment table (managed from the Security page).
- **Fail-closed**: no role from either source = access to the Dashboard only, nothing else.
- The **Super Admin** role (by name, not just the legacy `IsSA` flag) always gets full, unconditional access — this is what keeps the Security page itself reachable.

> **Operational note**: as of the last check, 149 of 159 active employees are assigned the **General Manager** role, which currently has **zero permissions configured**. Those employees will see only the Dashboard until someone with Super Admin access opens **Security → Permissions** and grants General Manager the pages it should see. This was a deliberate, client-confirmed choice (not a bug) — see development-plan.md Section 21 for the full reasoning.

## What's Pending / Not Yet Built

Everything below is scoped and understood (reference PHP controllers identified, and in most cases live row-counts checked) but not built. Ordered roughly by what's most likely to matter next:

- **General Manager role permissions** — see the operational note above; this blocks most of the workforce from using the app day-to-day until configured
- **Status Config** (Module 4) — `Status_Master` / `Status_config`, a generic status lookup admin screen (the lookup itself is already used read-only all over the app)
- **Terms** (Module 18) — `Transaction_Type` / `T/C Category` / `Configure T/C Type` / `T/C`
- **Maint. Status Config.** (`Maintenance_config`) — the other half of the Maintenance module
- **Reports module** — ~40 PHP controllers under `Reports/` (Breakdown Dashboard variants, Equipment History, Failure/Repeatative-Breakdown reports, SCM reports, Checklist/ShelfLife/Plan-vs-Actual reports, etc.). Far bigger than the 4-menu "CMMS Report" entry suggests — needs its own scoping pass
- **Training modules**: ITP (Individual Training Plan), Kaizen, OJT (On-the-Job Training), Training/Skill assignment — 4 substantial, entirely unbuilt modules (~20 PHP controllers combined)
- **IQF** (Inward Quality Format) — explicitly deferred by the client to be built last, as its own module
- **PR-PO**: Service-type PR/PO (Spare-type only is built), Invoice screen, Provision Amount action
- **AMC**: Calendar view, Report screen
- **Repairs**: Repair Calendar (read-only calendar view over already-captured data)
- **Audit Register**: explicit Planned/Actual/Revised linkage across multiple rows sharing one reference number (currently each entry is independent)
- **PokaYoke**: bulk assignment-generation was built, but the richer per-frequency branching logic from the reference model wasn't fully ported
- Server-side rate limiting / input-sanitization audit beyond what's already in place
- Dockerization / deployment pipeline

See development-plan.md Section 8's table for the full controller-by-controller inventory behind these, including live row counts where checked.
