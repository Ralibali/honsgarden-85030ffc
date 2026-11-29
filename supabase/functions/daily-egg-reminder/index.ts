// Receivers are selected by their Stockholm reminder time and shared farm log.
// Sends a short evening nudge to users who:
//   - have at least one active hen
//   - have NOT logged any eggs today
//   - have not opted out (reminder_settings.evening_reminder !== false)
// Email is enqueued via the standard pgmq queue, same pattern as weekly-report.
import { createClient } from "npm:@supabase/supabase-js@2.57.2";
import { pushDelivered } from "../_shared/pushResult.ts";

const APP_URL = "https://honsgarden.se/app";
const LOGO_URL = "https://sikbymtrbhrofysgkqsj.supabase.co/storage/v1/object/public/email-assets/logo-honsgarden.png";

Deno.serve(async (req) => {
  const auth = req.headers.get("Authorization") ?? "";
  const serviceKeyAuth = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  const cronSecret = Deno.env.get("CRON_SECRET") ?? "";
  const provided = auth.replace("Bearer ", "").trim();
  const okSecret = cronSecret && req.headers.get("x-cron-secret") === cronSecret;
  if (provided !== serviceKeyAuth && !okSecret) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401 });
  }
  const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  if (!serviceKey) {
    return new Response(JSON.stringify({ error: "config" }), { status: 500 });
  }
  const supabase = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } });

  // Use Stockholm date for "today" calculation
  const todayStr = new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Stockholm'}).format(new Date());
  const {error: scheduleError}=await supabase.rpc('enable_round_reminder_schedule');
  if(scheduleError) return new Response('Schedule unavailable',{status:503});
  const { data: profiles,error: dueError } = await supabase.rpc('due_egg_reminders');
  if(dueError) return new Response('Could not read reminder schedule',{status:503});

  if (!profiles?.length) {
    return new Response(JSON.stringify({ processed: 0 }), { headers: { "Content-Type": "application/json" } });
  }

  let sent = 0;
  let skipped = 0;

  for (const p of profiles) {
    try {
      // Check opt-out
      const { data: rs, error: settingsError } = await supabase
        .from("reminder_settings")
        .select("evening_reminder, enabled")
        .eq("user_id", p.user_id)
        .maybeSingle();

      if (settingsError) continue;
      if (rs && (rs.enabled === false || rs.evening_reminder === false)) {
        skipped++;
        continue;
      }

      const {data:owners,error:scopeError}=await supabase.rpc('get_farm_user_ids',{_uid:p.user_id});
      if(scopeError || !owners?.length) continue;
      // Must have active hens
      const { count: henCount } = await supabase
        .from("hens")
        .select("id", { count: "exact", head: true })
        .in("user_id", owners)
        .eq("is_active", true);
      if (!henCount) { skipped++; continue; }

      // Must have NOT logged eggs today
      const { count: eggCount, error: eggError } = await supabase
        .from("egg_logs")
        .select("id", { count: "exact", head: true })
        .in("user_id", owners)
        .eq("date", todayStr);
      if (eggError || eggCount !== 0) { skipped++; continue; }

      // Compute streak anchored from yesterday (we already know nothing is logged today).
      // Look back 30 days max — same rule as computeLogStreak in src/lib/logStreak.ts.
      const {data:claimed,error:claimError}=await supabase.rpc('claim_egg_reminder',{p_user:p.user_id});
      if(claimError || !claimed) continue;
      const name = (p.display_name || "").split(" ")[0] || "kompis";

      // Push först för alla som har en prenumeration, i webbläsaren eller i
      // appen. Mejl skickas som reserv när ingen notis faktiskt gick fram.
      // Push syns direkt på hemskärmen och når fler än mejl; copy anpassas efter streak.
      let pushed = false;
      try {
        const [{ data: webSubs }, { data: appTokens }] = await Promise.all([
          supabase.from("push_subscriptions").select("id").eq("user_id", p.user_id).limit(1),
          supabase.from("device_tokens").select("id").eq("user_id", p.user_id).limit(1),
        ]);
        if ((webSubs?.length ?? 0) > 0 || (appTokens?.length ?? 0) > 0) {
          const title = "Har någon kontrollerat redena idag?";
          const body = "Öppna gårdsrundan för att fylla i plocket, även om ni hittade noll ägg.";
          const pushResponse = await supabase.functions.invoke("send-push", {
            body: {
              user_ids: [p.user_id],
              title,
              body,
              url: "/app/eggs?log=1",
              tag: `egg-reminder-${todayStr}`,
            },
          });
          pushed = pushDelivered(pushResponse);
          if (!pushed) console.warn("egg reminder push not delivered, falling back to email", p.user_id);
        }
      } catch (err) {
        console.error("egg reminder push failed, falling back to email", p.user_id, err);
      }
      if (pushed) {
        sent++;
        continue;
      }

      const subject = "Glöm inte att räkna dagens ägg 🥚";

      const html = `<!doctype html><html><body style="margin:0;padding:0;background:#faf8f4;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;color:#2a2a28;">
<div style="max-width:560px;margin:0 auto;padding:32px 24px;">
  <div style="text-align:center;margin-bottom:20px;">
    <img src="${LOGO_URL}" alt="Hönsgården" width="56" height="56" style="border-radius:14px" />
  </div>
  <h1 style="font-family:'Young Serif',Georgia,serif;font-size:22px;color:hsl(142,32%,28%);margin:0 0 12px;">Hej ${name}!</h1>
  <p style="font-size:15px;line-height:1.55;color:hsl(22,12%,30%);margin:0 0 16px;">
    Gården saknar dagens plock. Registrera gärna även ett tomt rede.
  </p>
  <div style="text-align:center;margin:24px 0;">
    <a href="${APP_URL}/eggs?log=1" style="display:inline-block;background:hsl(142,32%,34%);color:#faf8f4;font-size:15px;font-weight:600;border-radius:14px;padding:14px 28px;text-decoration:none;">
      🥚 Logga dagens ägg
    </a>
  </div>
  <p style="font-size:12px;color:#999;line-height:1.5;margin:32px 0 0;">
    Du får detta som daglig kvällspåminnelse. Vill du inte ha den?
    Stäng av i appen under Inställningar → Påminnelser.
  </p>
</div></body></html>`;

      const messageId = `daily-egg-reminder-${p.user_id}-${todayStr}`;
      const {error:queueError}=await supabase.rpc("enqueue_email", {
        queue_name: "transactional_emails",
        payload: {
          to: p.email,
          from: "Hönsgården <noreply@notify.honsgarden.se>",
          sender_domain: "notify.honsgarden.se",
          subject,
          html,
          text: `Hej ${name}! Glöm inte att logga dagens ägg på ${APP_URL}/eggs`,
          purpose: "transactional",
          label: "daily-egg-reminder",
          message_id: messageId,
          queued_at: new Date().toISOString(),
        },
      });
      if(queueError) throw queueError;
      sent++;
    } catch (err) {
      console.error("daily-egg-reminder error", p.user_id, err);
    }
  }


  return new Response(JSON.stringify({ sent, skipped }), {
    headers: { "Content-Type": "application/json" },
  });
});
