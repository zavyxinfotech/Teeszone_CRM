/**
 * Secure Initial User Provisioning Script for TeesZone CRM
 * Run strictly in a trusted server/admin environment:
 *   SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... \
 *   SEED_ADMIN_PASSWORD=... SEED_ARCHANA_PASSWORD=... SEED_VIJAYA_PASSWORD=... \
 *   node supabase/seed/provision-users.mjs
 *
 * Note on shared contact email:
 * Both ARCHANA and VijayaDarshini N share business email `teeszoneoffice@gmail.com`.
 * Supabase Auth requires unique user identities for email-based login, so each
 * executive receives a private unique auth_email while their shared business contact
 * email is stored in `profiles.contact_email` and displayed in the UI.
 */

import { createClient } from '@supabase/supabase-js';

const {
  SUPABASE_URL,
  SUPABASE_SERVICE_ROLE_KEY,
  SEED_ADMIN_PASSWORD,
  SEED_ARCHANA_PASSWORD,
  SEED_VIJAYA_PASSWORD,
} = process.env;

if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
  console.error('Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY');
  process.exit(1);
}

if (!SEED_ADMIN_PASSWORD || !SEED_ARCHANA_PASSWORD || !SEED_VIJAYA_PASSWORD) {
  console.error('Missing SEED_ADMIN_PASSWORD, SEED_ARCHANA_PASSWORD, or SEED_VIJAYA_PASSWORD');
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
    password: SEED_ADMIN_PASSWORD,
  },
  {
    full_name: 'ARCHANA',
    designation: 'Sales Executive',
    contact_email: 'teeszoneoffice@gmail.com',
    auth_email: 'archana.sales@teeszone.internal',
    phone_e164: '+917550067723',
    role: 'sales_executive',
    password: SEED_ARCHANA_PASSWORD,
  },
  {
    full_name: 'VijayaDarshini N',
    designation: 'Sales Executive',
    contact_email: 'teeszoneoffice@gmail.com',
    auth_email: 'vijayadarshini.sales@teeszone.internal',
    phone_e164: '+917550067704',
    role: 'sales_executive',
    password: SEED_VIJAYA_PASSWORD,
  },
];

async function provision() {
  for (const u of INITIAL_USERS) {
    console.log(`Provisioning ${u.full_name} (${u.role})...`);

    const { data: existingProfile } = await adminClient
      .from('profiles')
      .select('id')
      .eq('auth_email', u.auth_email)
      .maybeSingle();

    if (existingProfile) {
      console.log(`  -> Profile already exists for ${u.auth_email}, skipping creation.`);
      continue;
    }

    const { data: authData, error: authErr } = await adminClient.auth.admin.createUser({
      email: u.auth_email,
      phone: u.phone_e164,
      password: u.password,
      email_confirm: true,
      phone_confirm: true,
      user_metadata: {
        full_name: u.full_name,
        role: u.role,
      },
    });

    if (authErr || !authData.user) {
      console.error(`  -> Failed to create auth user for ${u.full_name}:`, authErr?.message);
      process.exitCode = 1;
      continue;
    }

    const { error: profileErr } = await adminClient.from('profiles').insert({
      id: authData.user.id,
      full_name: u.full_name,
      designation: u.designation,
      contact_email: u.contact_email,
      auth_email: u.auth_email,
      phone_e164: u.phone_e164,
      role: u.role,
      is_active: true,
    });

    if (profileErr) {
      console.error(`  -> Failed to insert profile for ${u.full_name}:`, profileErr.message);
      await adminClient.auth.admin.deleteUser(authData.user.id);
      process.exitCode = 1;
      continue;
    }

    console.log(`  -> Provisioned successfully (id: ${authData.user.id}).`);
  }
}

provision();
