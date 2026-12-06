import { listPlusSubscriptions, verifiedCustomers } from "../_shared/billingIdentity.ts";
import { readBundleAccess } from '../_shared/bundleEntitlement.ts';
import { plusPriceIds } from "../_shared/stripeBilling.ts";
import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import Stripe from "https://esm.sh/stripe@18.5.0";
import { createClient } from "npm:@supabase/supabase-js@2.57.2";
import { isNativeCheckoutBlocked } from "../_shared/appleIap.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const PLAN_PRICE_ENV: Record<"monthly" | "yearly", string> = {
  monthly: "STRIPE_PRICE_MONTHLY",
  yearly: "STRIPE_PRICE_YEARLY",
};

// Äldre klienter kan fortfarande skicka gamla priceId:n. De används endast för
// att avgöra plan – nya köp måste alltid använda de aktuella env-konfigurerade priserna.
const LEGACY_PRICE_PLAN: Record<string, "monthly" | "yearly"> = {
  price_1T3joGHzffTezY82dRQc7GTO: "monthly",
  price_1T3jwRHzffTezY829aWQVXZr: "yearly",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function resolvePlanAndPrice(body: Record<string, unknown>) {
  const requestedPlan = typeof body.plan === "string" ? body.plan : null;
  const legacyPriceId = typeof body.priceId === "string" ? body.priceId : null;
  const plan = requestedPlan ?? (legacyPriceId ? LEGACY_PRICE_PLAN[legacyPriceId] : null);

  if (plan !== "monthly" && plan !== "yearly") {
    throw new Error("Invalid plan. Expected monthly or yearly.");
  }

  const priceId = Deno.env.get(PLAN_PRICE_ENV[plan]);
  if (!priceId) {
    throw new Error(`Stripe price is not configured for plan: ${plan}`);
  }

  return { plan, priceId };
}

function getSafeOrigin(req: Request) {
  const fallback = "https://honsgarden.se";
  const requested = req.headers.get("origin");
  if (!requested) return fallback;

  try {
    const url = new URL(requested);
    const configured = (Deno.env.get("APP_ALLOWED_ORIGINS") ?? "")
      .split(",")
      .map((value) => value.trim())
      .filter(Boolean);
    const defaults = [
      "https://honsgarden.se",
      "https://www.honsgarden.se",
      "https://honsgarden.app",
      "https://www.honsgarden.app",
      "https://honsgarden.lovable.app",
    ];
    const allowed = new Set([...defaults, ...configured]);
    const isLocalDev = url.protocol === "http:" && ["localhost", "127.0.0.1"].includes(url.hostname);
    return allowed.has(url.origin) || isLocalDev ? url.origin : fallback;
  } catch {
    return fallback;
  }
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
    const stripeKey = Deno.env.get("STRIPE_SECRET_KEY") ?? "";
    if (!supabaseUrl || !anonKey || !serviceRoleKey || !stripeKey) {
      throw new Error("Checkout backend is not fully configured");
    }

    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) return json({ error: "User not authenticated" }, 401);

    const supabaseAuth = createClient(supabaseUrl, anonKey);
    const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false },
    });

    const token = authHeader.slice("Bearer ".length).trim();
    const { data, error: authError } = await supabaseAuth.auth.getUser(token);
    if (authError || !data.user?.email) return json({ error: "User not authenticated" }, 401);
    const user = data.user;
    if((await readBundleAccess(supabaseAdmin,user.id)).active)return json({error:'Du har redan Odling + Höns Plus. Hantera kombopaketet under Inställningar.'},409);

    const body = await req.json().catch(() => ({}));
    if (isNativeCheckoutBlocked(req.headers.get("x-supabase-client-platform"), (body as Record<string, unknown>).platform)) {
      return json({
        error: "native_store_billing_required",
        message: "Plus in the app is sold through App Store or Google Play.",
      }, 400);
    }
    const { plan, priceId } = resolvePlanAndPrice(body as Record<string, unknown>);
    const origin = getSafeOrigin(req);

    const stripe = new Stripe(stripeKey, { apiVersion: "2025-08-27.basil" });

    const { data: profile, error: profileError } = await supabaseAdmin
      .from("profiles")
      .select("stripe_customer_id")
      .eq("user_id", user.id)
      .maybeSingle();
    if (profileError) throw new Error(`Profile lookup failed: ${profileError.message}`);

    const identity = await verifiedCustomers(stripe, user, profile?.stripe_customer_id, plusPriceIds(Deno.env.get("STRIPE_PRICE_MONTHLY"), Deno.env.get("STRIPE_PRICE_YEARLY")));
    if (identity.ids.length > 1 || identity.needsReview) {
      return json({ error: "Fakturakontot behöver verifieras innan ett nytt köp kan startas." }, 409);
    }
    let customerId = identity.ids[0];
    if (!customerId) {
      const created = await stripe.customers.create({
        email: user.email,
        metadata: { supabase_user_id: user.id, billing_app: "honsgarden" },
      }, { idempotencyKey: `honsgarden-customer-${user.id}-${profile?.stripe_customer_id ?? "new"}` });
      customerId = created.id;
    }
    const { error: saveCustomerError } = await supabaseAdmin
      .from("profiles").update({ stripe_customer_id: customerId }).eq("user_id", user.id);
    if (saveCustomerError) throw new Error("Could not persist verified billing identity");

    const existing = await listPlusSubscriptions(stripe, [customerId], plusPriceIds(Deno.env.get("STRIPE_PRICE_MONTHLY"), Deno.env.get("STRIPE_PRICE_YEARLY")));
    const blocking = existing.find(subscription => ["active", "trialing", "past_due", "paused"].includes(subscription.status));

    if (blocking) {
      const portal = await stripe.billingPortal.sessions.create({
        customer: customerId,
        return_url: `${origin}/app/premium`,
      });
      return json({
        error: "already_subscribed",
        message: "Du har redan en prenumeration. Vi öppnar kundportalen.",
        portal_url: portal.url,
        subscription_status: blocking.status,
      });
    }

    const session = await stripe.checkout.sessions.create({
      customer: customerId,
      client_reference_id: user.id,
      line_items: [{ price: priceId, quantity: 1 }],
      mode: "subscription",
      allow_promotion_codes: true,
      metadata: {
        supabase_user_id: user.id,
        plan,
        premium_type: "subscription",
      },
      subscription_data: {
        metadata: {
          supabase_user_id: user.id,
          plan,
          premium_type: "subscription",
        },
      },
      success_url: `${origin}/app/premium?success=true&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origin}/app/premium?canceled=true`,
    });

    if (!session.url) throw new Error("Stripe did not return a checkout URL");
    return json({ url: session.url });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error("[create-checkout]", message);
    return json({ error: message }, 500);
  }
});
