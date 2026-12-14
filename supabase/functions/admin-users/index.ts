// Supabase Edge Function: admin-users
// Handles secure Admin-only user provisioning, profile updates, and password resets
// using SUPABASE_SERVICE_ROLE_KEY strictly on the server side.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.47.10';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return new Response(JSON.stringify({ error: 'Missing Authorization header' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Verify caller identity using their JWT
    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });

    const {
      data: { user: caller },
      error: authError,
    } = await userClient.auth.getUser();

    if (authError || !caller) {
      return new Response(JSON.stringify({ error: 'Invalid or expired session' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Verify caller is an active admin
    const adminClient = createClient(supabaseUrl, serviceRoleKey);
    const { data: callerProfile, error: profileError } = await adminClient
      .from('profiles')
      .select('role, is_active')
      .eq('id', caller.id)
      .single();

    if (profileError || !callerProfile || !callerProfile.is_active || callerProfile.role !== 'admin') {
      return new Response(JSON.stringify({ error: 'Forbidden: Admin access required' }), {
        status: 403,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const body = await req.json();
    const { action } = body;

    if (action === 'create_user') {
      const { full_name, designation, contact_email, auth_email, phone_e164, role, password } = body;

      if (!full_name || !contact_email || !auth_email || !password || password.length < 8) {
        return new Response(
          JSON.stringify({ error: 'Missing required fields or password shorter than 8 characters' }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      const safeRole = role === 'admin' ? 'admin' : 'sales_executive';

      const { data: createdAuth, error: createErr } = await adminClient.auth.admin.createUser({
        email: auth_email.trim().toLowerCase(),
        phone: phone_e164 || undefined,
        password,
        email_confirm: true,
        phone_confirm: Boolean(phone_e164),
        user_metadata: { full_name: full_name.trim(), must_change_password: true },
        app_metadata: { role: safeRole },
      });

      if (createErr || !createdAuth.user) {
        return new Response(JSON.stringify({ error: createErr?.message || 'Failed to create auth user' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const { data: profile, error: insertErr } = await adminClient
        .from('profiles')
        .upsert(
          {
            id: createdAuth.user.id,
            full_name: full_name.trim(),
            designation: designation?.trim() || null,
            contact_email: contact_email.trim().toLowerCase(),
            auth_email: auth_email.trim().toLowerCase(),
            phone_e164: phone_e164 || null,
            role: safeRole,
            is_active: true,
          },
          { onConflict: 'id' }
        )
        .select()
        .single();

      if (insertErr) {
        await adminClient.auth.admin.deleteUser(createdAuth.user.id);
        return new Response(JSON.stringify({ error: insertErr.message }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      await adminClient.from('audit_logs').insert({
        actor_id: caller.id,
        entity_type: 'profile',
        entity_id: profile.id,
        action: 'CREATE_USER',
        new_values: { full_name: profile.full_name, role: profile.role, contact_email: profile.contact_email },
      });

      return new Response(JSON.stringify({ user: profile }), {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (action === 'update_user') {
      const { user_id, full_name, designation, contact_email, phone_e164, role, is_active } = body;
      if (!user_id) {
        return new Response(JSON.stringify({ error: 'user_id is required' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      if (user_id === caller.id && is_active === false) {
        return new Response(JSON.stringify({ error: 'Cannot deactivate your own admin account' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const { data: updated, error: updateErr } = await adminClient
        .from('profiles')
        .update({
          full_name: full_name?.trim(),
          designation: designation?.trim() || null,
          contact_email: contact_email?.trim().toLowerCase(),
          phone_e164: phone_e164 || null,
          role: role === 'admin' ? 'admin' : 'sales_executive',
          is_active: typeof is_active === 'boolean' ? is_active : undefined,
        })
        .eq('id', user_id)
        .select()
        .single();

      if (updateErr) {
        return new Response(JSON.stringify({ error: updateErr.message }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      // If deactivated, ban in Supabase Auth to prevent new logins immediately
      if (typeof is_active === 'boolean') {
        await adminClient.auth.admin.updateUserById(user_id, {
          ban_duration: is_active ? 'none' : '876000h',
        });
      }

      return new Response(JSON.stringify({ user: updated }), {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (action === 'reset_password') {
      const { user_id, new_password } = body;
      if (!user_id || !new_password || new_password.length < 8) {
        return new Response(JSON.stringify({ error: 'user_id and new_password (>=8 chars) required' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const { error: pwErr } = await adminClient.auth.admin.updateUserById(user_id, {
        password: new_password,
      });

      if (pwErr) {
        return new Response(JSON.stringify({ error: pwErr.message }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      await adminClient.from('audit_logs').insert({
        actor_id: caller.id,
        entity_type: 'profile',
        entity_id: user_id,
        action: 'ADMIN_PASSWORD_RESET',
      });

      return new Response(JSON.stringify({ success: true }), {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    return new Response(JSON.stringify({ error: 'Unsupported action' }), {
      status: 400,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: err instanceof Error ? err.message : 'Internal error' }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
