# TeesZone CRM — Sales Team Edition

Production-ready internal B2B sales CRM for **TeesZone Clothing Private Limited**, built with **React + Vite + TypeScript + Tailwind CSS + Supabase (PostgreSQL, Auth, RLS, Edge Functions)**.

## Architecture Highlights
- **Role-Based Access Control (RBAC)** enforced at both the React Router layer and **Supabase PostgreSQL Row Level Security (RLS)**.
- **Two Roles**:
  - `admin` (Managing Director — full pipeline visibility, user provisioning, lead reassignment, archiving, CRM settings, full Excel exports).
  - `sales_executive` (strictly scoped to assigned leads, follow-ups, personal dashboard, and permitted exports).
- **Mandatory Business Rules Enforced Server-Side**:
  - Every lead has an owner (`assigned_to`).
  - Every active lead has a `next_follow_up_at` timestamp.
  - Closed leads (`Won`, `Lost`, `Not Interested`) clear pending follow-ups and require order value / closure reason.
  - Activities, `lead_status_history`, and `audit_logs` are immutable.
  - Duplicate active mobile numbers are blocked via a partial unique index + `check_duplicate_active_lead` RPC (with documented Admin-only override).
  - Dates are stored in UTC and displayed in `Asia/Kolkata`.

## Quick Start
1. Copy `.env.example` to `.env` and fill in `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
2. Apply SQL migrations in `supabase/migrations/` (`001`, `002`, `003`) to your Supabase project.
3. Deploy the Edge Function `supabase/functions/admin-users`.
4. Provision the initial 3 users via `supabase/seed/provision-users.mjs`.
5. Run `npm install && npm run dev`.

See [docs/DEPLOYMENT_AND_SETUP.md](docs/DEPLOYMENT_AND_SETUP.md) and [docs/TEST_PLAN_AND_CHECKLIST.md](docs/TEST_PLAN_AND_CHECKLIST.md) for full details.
