import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 200, headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

    const adminClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const email = "admin@sairam.com";
    const password = "admin@123";

    // Check if user already exists
    const { data: existingUsers, error: listError } = await adminClient.auth.admin.listUsers();
    if (listError) {
      return new Response(JSON.stringify({ error: listError.message }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const existing = (existingUsers.users || []).find((u) => u.email === email);

    let userId: string;

    if (existing) {
      const { data: updated, error: updateError } = await adminClient.auth.admin.updateUserById(
        existing.id,
        { password },
      );
      if (updateError) {
        return new Response(JSON.stringify({ error: updateError.message }), {
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      userId = updated.user.id;
    } else {
      const { data: newUser, error: createError } = await adminClient.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
      });
      if (createError) {
        return new Response(JSON.stringify({ error: createError.message }), {
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      userId = newUser.user.id;
    }

    // Get company
    const { data: company } = await adminClient
      .from("companies")
      .select("id")
      .eq("name", "Sai Ram Sales & Service")
      .maybeSingle();

    if (!company) {
      return new Response(JSON.stringify({ error: "Company not found" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Upsert profile
    const { error: profileError } = await adminClient
      .from("profiles")
      .upsert({
        id: userId,
        company_id: company.id,
        full_name: "Super Admin",
        phone: "+919999999999",
        is_active: true,
      }, { onConflict: "id" });

    if (profileError) {
      return new Response(JSON.stringify({ error: profileError.message }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Get Super Admin role
    const { data: role } = await adminClient
      .from("roles")
      .select("id")
      .eq("company_id", company.id)
      .eq("name", "Super Admin")
      .maybeSingle();

    if (!role) {
      return new Response(JSON.stringify({ error: "Super Admin role not found" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Assign Super Admin role
    await adminClient
      .from("user_roles")
      .upsert({
        user_id: userId,
        role_id: role.id,
      }, { onConflict: "user_id,role_id" });

    return new Response(
      JSON.stringify({
        success: true,
        message: `Super Admin user created/updated: ${email}`,
        user_id: userId,
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ error: err.message }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }
});
