/**
 * Secure, Idempotent Initial User Provisioning Script for TeesZone CRM
 *
 * Loads server-only credentials from process.env or local gitignored `.env.server.local`
 * (and reads `VITE_SUPABASE_URL` fallback from `.env.local` if `SUPABASE_URL` is not set).
 * NEVER commit `.env.server.local` or `.env.local` to Git.
 *
 * Usage:
 *   node supabase/seed/provision-users.mjs
 */

import fs from 'node:fs';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';

function loadEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return;
  const lines = fs.readFileSync(filePath, 'utf8').split(/\r?\n/);
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIdx = line.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = line.slice(0, eqIdx).trim();
    let val = line.slice(eqIdx + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

const rootDir = process.cwd();
loadEnvFile(path.join(rootDir, '.env.server.local'));
loadEnvFile(path.join(rootDir, '.env.local'));

const SUPABASE_URL = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim();
const SUPABASE_SERVICE_ROLE_KEY = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
const SEED_INITIAL_PASSWORD = (process.env.SEED_INITIAL_PASSWORD || '').trim();

if (!SUPABASE_URL || !SUPABASE_URL.startsWith('https://')) {
  console.error('Missing or invalid SUPABASE_URL (or VITE_SUPABASE_URL in .env.local).');
  process.exit(1);
}

if (!SUPABASE_SERVICE_ROLE_KEY) {
  console.error(
    'Missing SUPABASE_SERVICE_ROLE_KEY. Set it in process.env or .env.server.local (gitignored).'
  );
  process.exit(1);
}

if (
  !SUPABASE_SERVICE_ROLE_KEY.startsWith('sb_secret_') &&
  !SUPABASE_SERVICE_ROLE_KEY.startsWith('eyJ')
) {
  console.error(
    'SUPABASE_SERVICE_ROLE_KEY format is invalid. Expected a Supabase secret key (sb_secret_...) or service_role JWT.'
  );
  process.exit(1);
}

if (!SEED_INITIAL_PASSWORD || SEED_INITIAL_PASSWORD.length < 8) {
  console.error('Missing or weak SEED_INITIAL_PASSWORD (minimum 8 characters required).');
  process.exit(1);
}

const adminClient = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const INITIAL_USERS = [
  {
    full_name: 'SAKTHIVEL M',
    designation: 'Managing Director',
    contact_email: 'teeszoindia@gmail.com',
    auth_email: 'teeszoindia@gmail.com',
    phone_e164: '+917550067707',
    role: 'admin',
  },
  {
    full_name: 'ARCHANA',
    designation: 'Sales Executive',
    contact_email: 'teeszoneoffice@gmail.com',
    auth_email: 'archana.sales@teeszone.internal',
    phone_e164: '+917550067723',
    role: 'sales_executive',
  },
  {
    full_name: 'VijayaDarshini N',
    designation: 'Sales Executive',
    contact_email: 'teeszoneoffice@gmail.com',
    auth_email: 'vijayadarshini.sales@teeszone.internal',
    phone_e164: '+917550067704',
    role: 'sales_executive',
  },
];

async function findAuthUserByEmail(email) {
  const { data, error } = await adminClient.auth.admin.listUsers({ page: 1, perPage: 200 });
  if (error) {
    if (error.status === 401) {
      throw new Error(
        'Supabase Auth Admin API returned 401 Unauthorized. Verify SUPABASE_SERVICE_ROLE_KEY matches this project.'
      );
    }
    throw error;
  }
  return data.users.find((u) => (u.email || '').toLowerCase() === email.toLowerCase()) || null;
}

async function provision() {
  for (const u of INITIAL_USERS) {
    console.log(`Provisioning ${u.full_name} (${u.role}, ${u.auth_email})...`);

    let authUser = await findAuthUserByEmail(u.auth_email);
    let isNewlyCreated = false;

    if (!authUser) {
      const { data: created, error: createErr } = await adminClient.auth.admin.createUser({
        email: u.auth_email,
        phone: u.phone_e164,
        password: SEED_INITIAL_PASSWORD,
        email_confirm: true,
        phone_confirm: true,
        user_metadata: {
          full_name: u.full_name,
          must_change_password: true,
        },
        app_metadata: {
          role: u.role,
        },
      });

      if (createErr || !created.user) {
        console.error(`  -> Failed to create auth user for ${u.full_name}:`, createErr?.message);
        process.exitCode = 1;
        continue;
      }
      authUser = created.user;
      isNewlyCreated = true;
      console.log(`  -> Created auth user (id: ${authUser.id}).`);
    } else {
      await adminClient.auth.admin.updateUserById(authUser.id, {
        app_metadata: { ...authUser.app_metadata, role: u.role },
      });
      console.log(`  -> Auth user already exists (id: ${authUser.id}), reconciling profile.`);
    }

    const { data: existingProfile } = await adminClient
      .from('profiles')
      .select('id, must_change_password')
      .eq('id', authUser.id)
      .maybeSingle();

    const shouldForceChange = isNewlyCreated
      ? true
      : Boolean(existingProfile?.must_change_password || authUser.user_metadata?.must_change_password);

    const { error: upsertErr } = await adminClient.from('profiles').upsert(
      {
        id: authUser.id,
        full_name: u.full_name,
        designation: u.designation,
        contact_email: u.contact_email,
        auth_email: u.auth_email,
        phone_e164: u.phone_e164,
        role: u.role,
        is_active: true,
        must_change_password: shouldForceChange,
      },
      { onConflict: 'id' }
    );

    if (upsertErr) {
      console.error(`  -> Failed to reconcile profile for ${u.full_name}:`, upsertErr.message);
      process.exitCode = 1;
    } else {
      console.log(
        `  -> Profile reconciled (role=${u.role}, must_change_password=${shouldForceChange}).`
      );
    }
  }
}

provision().catch((err) => {
  console.error('Provisioning error:', err instanceof Error ? err.message : err);
  process.exit(1);
});
