# TeesZone CRM — Acceptance Test Plan & Production Readiness Checklist

## 1. Automated Tests
- **Frontend Unit & Schema Validation Tests**: `npm test`
  - `src/test/validation.test.ts` — E.164 phone normalization (+91 default), invalid characters/lengths, closed status checks, WhatsApp link formatting, INR formatting.
  - `src/test/schemas.test.ts` — Lead creation Zod schema, whitespace rejection, decimal quantity rejection, conditional `Other` product validation, `Won` value requirement, `Lost` reason requirement, active follow-up requirement.
- **Database RLS & Security Tests**: `supabase/tests/rls_security_test.sql`
  - Verifies cross-executive isolation (Exec B cannot read Exec A's leads).
  - Verifies role-escalation prevention (Exec B cannot update `profiles.role` to `admin`).
  - Verifies Admin visibility across all leads.

## 2. Manual Acceptance Test Matrix
- **Authentication**:
  - [ ] Admin logs in with email + password -> redirected to Managing Director Dashboard.
  - [ ] Sales executives log in -> redirected to Personal Sales Dashboard.
  - [ ] Invalid credentials show clear inline error.
  - [ ] Deactivated account is immediately signed out and blocked.
- **Lead Management**:
  - [ ] Lead creation completes in < 1 minute with E.164 normalization.
  - [ ] Duplicate active mobile triggers warning; Admin can override with documented reason.
  - [ ] Search, filters, sorting, and pagination query PostgreSQL directly.
- **Follow-ups & Pipeline**:
  - [ ] Overdue, Today, and Upcoming buckets use `Asia/Kolkata` day boundaries.
  - [ ] Completing a follow-up atomically logs an immutable activity and schedules the next follow-up.
  - [ ] Marking `Won` requires `final_order_value > 0`; `Lost` requires `lost_reason`.
- **Responsive Viewports**:
  - [ ] Verified at 1440px (Desktop), 1024px (Laptop), 768px (Tablet), 320px (Mobile).
  - [ ] No horizontal overflow; 44px touch targets on mobile.

## 3. Production Readiness Checklist
- [x] `VITE_*` contains only Supabase URL and publishable/anon key.
- [x] RLS enabled on all 7 application tables (`profiles`, `crm_settings`, `leads`, `activities`, `lead_status_history`, `notifications`, `audit_logs`).
- [x] Immutable triggers on `activities`, `lead_status_history`, and `audit_logs`.
- [x] TypeScript strict mode (`tsc -b`) and Vite production build (`vite build`) pass.
- [ ] Supabase project backups & Point-in-Time Recovery (PITR) enabled in Supabase Dashboard.
- [ ] SMS provider (e.g., Twilio/MSG91) configured in Supabase Auth if Phone OTP is used in production.
