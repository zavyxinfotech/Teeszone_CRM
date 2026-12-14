# TeesZone CRM — Supabase Setup, Provisioning & Deployment Guide

## 1. Environment Variables
Create `.env` in the project root (never commit `.env` to Git):

```env
VITE_SUPABASE_URL=https://<your-project-ref>.supabase.co
VITE_SUPABASE_ANON_KEY=<your-supabase-publishable-or-anon-key>
VITE_APP_TIMEZONE=Asia/Kolkata
```

> **Security Rule**: Never place `SUPABASE_SERVICE_ROLE_KEY`, database passwords, or admin passwords in any `VITE_*` variable.

## 2. Database Migrations
Run the SQL files in `supabase/migrations/` in exact order using the Supabase SQL Editor or `supabase db push`:
1. `supabase/migrations/001_initial_schema.sql` — tables, enums, constraints, indexes, default settings.
2. `supabase/migrations/002_rls_and_triggers.sql` — Row Level Security policies, immutability guards, audit & status history triggers.
3. `supabase/migrations/003_rpc_functions.sql` — transactional RPCs (`check_duplicate_active_lead`, `complete_followup_and_schedule`, `transition_lead_status`, `reassign_lead`, `deactivate_user_and_reassign`, `get_dashboard_metrics`, `get_salesperson_report`).

## 3. Deploy the Admin User Provisioning Edge Function
```bash
supabase functions deploy admin-users
```
The function automatically receives `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` inside the Supabase Edge runtime and verifies that the caller is an active `admin` before performing any `auth.admin` operation.

## 4. Initial User Provisioning (SAKTHIVEL M, ARCHANA, VijayaDarshini N)
Because `ARCHANA` and `VijayaDarshini N` share the business contact email `teeszoneoffice@gmail.com`, Supabase Auth requires unique login identities. The provisioning script assigns private unique `auth_email` values while storing and displaying `teeszoneoffice@gmail.com` in `profiles.contact_email`. Both executives can also log in via **Mobile OTP** using their unique registered mobile numbers once SMS Auth is configured in Supabase.

Run the provisioning script from a trusted server/terminal:
```bash
export SUPABASE_URL="https://<your-project-ref>.supabase.co"
export SUPABASE_SERVICE_ROLE_KEY="<your-service-role-key>"
export SEED_ADMIN_PASSWORD="<strong-password-1>"
export SEED_ARCHANA_PASSWORD="<strong-password-2>"
export SEED_VIJAYA_PASSWORD="<strong-password-3>"

node supabase/seed/provision-users.mjs
```

### Seeded Login Identities
| Name | Role | Contact Email | Login Email (`auth_email`) | Mobile |
|---|---|---|---|---|
| SAKTHIVEL M | `admin` | `teeszoindia@gmail.com` | `teeszoindia@gmail.com` | `+917550067707` |
| ARCHANA | `sales_executive` | `teeszoneoffice@gmail.com` | `archana.sales@teeszone.internal` | `+917550067723` |
| VijayaDarshini N | `sales_executive` | `teeszoneoffice@gmail.com` | `vijayadarshini.sales@teeszone.internal` | `+917550067704` |

## 5. Production Build & Hosting
```bash
npm run build
```
Deploy the `dist/` folder to Vercel, Cloudflare Pages, or Netlify with SPA fallback routing (`/* -> /index.html`) and set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in the host's environment settings.
