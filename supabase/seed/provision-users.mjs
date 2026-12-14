/**
 * Secure, Idempotent Initial User Provisioning Script for TeesZone CRM
 * Run strictly in a trusted server/admin environment:
 *   SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... \
 *   SEED_INITIAL_PASSWORD=... \
 *   node supabase/seed/provision-users.mjs
 *
 * Note on shared business email:
 * Both ARCHANA and VijayaDarshini N share business email `teeszoneoffice@gmail.com`.
 * Supabase Auth requires unique user identities for email-based login, so each
 * executive receives a private unique auth_email while their shared business contact
 * email is stored in `profiles.contact_email` and displayed in the UI.
 */

import { createClient } from '@supabase/supabase-js';

const {
  SUPABASE_URL,
  SUPABASE_SERVICE_ROLE_KEY,
  SEED_INITIAL_PASSWORD,
} = process.env;

if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
  console.error('Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY');
  process.exit(1);
}

if (!SEED_INITIAL_PASSWORD) {
  console.error('Missing SEED_INITIAL_PASSWORD');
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
  if (error) throw error;
  return data.users.find((u) => (u.email || '').toLowerCase() === email.toLowerCase()) || null;
}

async function provision() {
  for (const u of INITIAL_USERS) {
    console.log(`Provisioning ${u.full_name} (${u.role}, ${u.auth_email})...`);

    let authUser = await findAuthUserByEmail(u.auth_email);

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
      console.log(`  -> Created auth user (id: ${authUser.id}).`);
    } else {
      // Reconcile metadata without resetting password if user already exists
      await adminClient.auth.admin.updateUserById(authUser.id, {
        app_metadata: { ...authUser.app_metadata, role: u.role },
      });
      console.log(`  -> Auth user already exists (id: ${authUser.id}), reconciling profile.`);
    }

    // Use upsert so 004_signup_profile_trigger.sql never causes a duplicate PK error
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
      },
      { onConflict: 'id' }
    );

    if (upsertErr) {
      console.warn(`  -> Profile upsert note for ${u.full_name}:`, upsertErr.message);
    } else {
      console.log(`  -> Profile reconciled successfully.`);
    }
  }
}

provision();
