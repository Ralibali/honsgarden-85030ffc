import { createClient } from "npm:@supabase/supabase-js@2.57.2";
import { callAi } from "../_shared/ai.ts";
import { selectAll } from "../_shared/selectAll.ts";

const LOGO_URL = "https://sikbymtrbhrofysgkqsj.supabase.co/storage/v1/object/public/email-assets/logo-honsgarden.png";
const APP_URL = "https://honsgarden.se/app";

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
    console.error("Missing required env vars");
    return new Response(JSON.stringify({ error: "config" }), { status: 500 });
  }

  const supabase = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false },
  });

  // 1. Get all premium users
  const { data: appPremiumUsers, error: usersErr } = await supabase
    .from("profiles")
    .select("user_id, email, display_name, preferences")
    .eq("subscription_status", "premium")
    .not("email", "is", null);

  let bundleUsers: typeof appPremiumUsers=[];
  if(Deno.env.get('UNIFIED_ACCOUNT_ENABLED')==='true'){
    const {data:grants,error:grantError}=await selectAll(()=>supabase.from('bundle_entitlements').select('user_id').eq('active',true).gt('active_until',new Date().toISOString()).order('user_id'));
    if(grantError)return new Response('Plus-status kunde inte hämtas',{status:503});
    const bundleIds=(grants??[]).map(g=>g.user_id);
    for(let offset=0;offset<bundleIds.length;offset+=100){const {data,error}=await supabase.from('profiles').select('user_id,email,display_name,preferences').in('user_id',bundleIds.slice(offset,offset+100)).not('email','is',null);if(error)return new Response('Plus-status kunde inte hämtas',{status:503});bundleUsers.push(...(data||[]));}
  }
  const premiumUsers=[...new Map([...(appPremiumUsers||[]),...bundleUsers].map(user=>[user.user_id,user])).values()];
  if (usersErr || !premiumUsers?.length) {
    console.log("No premium users or error", usersErr);
    return new Response(JSON.stringify({ processed: 0 }), {
      headers: { "Content-Type": "application/json" },
    });
  }

  const now = new Date();
  const todayStr = new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Stockholm'}).format(now);
  const offset = (n:number) => new Date(Date.parse(todayStr+'T12:00:00Z') + n*86400000).toISOString().slice(0,10);
  const weekAgoStr=offset(-6), twoWeeksAgoStr=offset(-13);
  const weekAgo=new Date(weekAgoStr+'T12:00:00Z');

  let sent = 0;

  for (const user of premiumUsers) {
    try {
      // Skip users who opted out
      const prefs = (user.preferences && typeof user.preferences === "object") ? user.preferences as Record<string, unknown> : {};
      if (prefs.weekly_report_email === false) continue;
      const { data: owners, error: scopeError } = await supabase.rpc('get_farm_user_ids',{_uid:user.user_id});
      if (scopeError || !owners?.length) continue;
      // 2. Fetch egg data for this & last week
      const [eggsThisWeek, eggsLastWeek, hens, choresCompleted, diary] = await Promise.all([
        selectAll(() =>
          supabase
            .from("egg_logs")
            .select("count, date")
            .in("user_id", owners)
            .gte("date", weekAgoStr)
            .lte("date", todayStr)
            .order("id"),
        ),
        selectAll(() =>
          supabase
            .from("egg_logs")
            .select("count,date")
            .in("user_id", owners)
            .gte("date", twoWeeksAgoStr)
            .lt("date", weekAgoStr)
            .order("id"),
        ),
        selectAll(() =>
          supabase
            .from("hens")
            .select("id")
            .in("user_id", owners)
            .eq("is_active", true)
            .order("id"),
        ),
        selectAll(() =>
          supabase
            .from("chore_completions")
            .select("id")
            .in("user_id", owners)
            .gte("completed_date", weekAgoStr)
            .lte("completed_date", todayStr)
            .order("id"),
        ),
        supabase.from('health_logs').select('date,chart_event').in('user_id',owners).eq('type','diary').not('chart_event','is',null).gte('date',weekAgoStr).lte('date',todayStr).order('date',{ascending:false}).limit(1),
      ]);

      if ([eggsThisWeek,eggsLastWeek,hens,choresCompleted].some(r => r.error)) continue;
      const recorded=new Set(eggsThisWeek.data?.map(r=>r.date)).size;
      const comparable=recorded===7 && new Set(eggsLastWeek.data?.map(r=>r.date)).size===7;
      const totalEggs = (eggsThisWeek.data || []).reduce(
        (sum, r) => sum + (r.count || 0),
        0
      );
      const prevTotalEggs = (eggsLastWeek.data || []).reduce(
        (sum, r) => sum + (r.count || 0),
        0
      );
      const note=diary.data?.[0];
      const labels:Record<string,string>={feed:'Foderbyte',arrival:'Nya hönor',moult:'Ruggning',other:'En dagbokshändelse'};
      const diaryLine=note && labels[note.chart_event] ? `${labels[note.chart_event]} antecknades ${note.date}.` : '';
      const henCount = hens.data?.length || 0;
      const choresCount = choresCompleted.data?.length || 0;
      const avgPerDay = recorded ? (totalEggs / recorded).toFixed(1) : "–";

      // Find best day
      const dayMap: Record<string, number> = {};
      for (const r of eggsThisWeek.data || []) {
        dayMap[r.date] = (dayMap[r.date] || 0) + (r.count || 0);
      }
      const bestDayEntry = Object.entries(dayMap).sort((a, b) => b[1] - a[1])[0];
      const bestDay = bestDayEntry
        ? `${new Date(bestDayEntry[0]).toLocaleDateString("sv-SE", { weekday: "long" })} (${bestDayEntry[1]} ägg)`
        : "—";

      // Egg trend
      const eggDiff = totalEggs - prevTotalEggs;
      const trendEmoji = !comparable ? "📒" : eggDiff > 0 ? "📈" : eggDiff < 0 ? "📉" : "➡️";
      const trendText = !comparable ? `Registrerat ${recorded} av 7 dagar. Veckorna behöver komplett underlag för jämförelse.` :
        eggDiff > 0
          ? `+${eggDiff} fler ägg än förra veckan`
          : eggDiff < 0
          ? `${eggDiff} färre ägg än förra veckan`
          : "Samma som förra veckan";

      // 3. Get AI insight
      let aiInsight = "";
      try {
        const season = getSeason(now);
        const ai = await callAi({
          model: "google/gemini-2.5-flash-lite",
          messages: [
            {
              role: "user",
              content: `Du är en kunnig hönsgårdsrådgivare. Ge ETT kort, personligt tips (max 40 ord) på svenska baserat på: ${totalEggs} registrerade ägg på ${recorded} av 7 dagar denna vecka, ${henCount} höns, säsong: ${season}. Var uppmuntrande. Svara med bara tipset, inget annat.`,
            },
          ],
        });
        if (ai.ok) {
          aiInsight = ai.text.trim();
        }
      } catch {
        // Non-blocking
      }

      const displayName = user.display_name || user.email?.split("@")[0] || "Hönsägare";
      const weekLabel = `${weekAgo.toLocaleDateString("sv-SE", { day: "numeric", month: "short" })} – ${now.toLocaleDateString("sv-SE", { day: "numeric", month: "short" })}`;

      // 4. Build email
      const html = `
<div style="font-family: 'Inter', Arial, sans-serif; max-width: 540px; padding: 36px 28px; background: #ffffff;">
  <img src="${LOGO_URL}" width="140" alt="Hönsgården" style="margin: 0 0 28px;" />

  <h1 style="font-family: 'Young Serif', Georgia, serif; font-size: 22px; color: hsl(22,18%,12%); margin: 0 0 6px;">
    Din veckorapport 📋
  </h1>
  <p style="font-size: 13px; color: hsl(22,12%,55%); margin: 0 0 24px;">${weekLabel}</p>

  <p style="font-size: 15px; color: hsl(22,12%,44%); line-height: 1.6; margin: 0 0 24px;">
    Hej <strong>${displayName}</strong>! Här är en sammanfattning av din vecka på gården.
  </p>

  <!-- Stats cards -->
  <div style="background: linear-gradient(135deg, hsl(142,32%,96%), hsl(35,32%,95%)); border-radius: 16px; padding: 24px; margin: 0 0 24px;">
    <table style="width: 100%; border-collapse: collapse;">
      <tr>
        <td style="padding: 10px 8px; vertical-align: top; width: 50%;">
          <div style="font-size: 28px; font-weight: 700; color: hsl(142,32%,28%);">${totalEggs}</div>
          <div style="font-size: 12px; color: hsl(22,12%,50%); margin-top: 2px;">ägg totalt 🥚</div>
        </td>
        <td style="padding: 10px 8px; vertical-align: top; width: 50%;">
          <div style="font-size: 28px; font-weight: 700; color: hsl(142,32%,28%);">${avgPerDay}</div>
          <div style="font-size: 12px; color: hsl(22,12%,50%); margin-top: 2px;">ägg per registrerad dag · ${recorded}/7 dagar</div>
        </td>
      </tr>
      <tr>
        <td style="padding: 10px 8px; vertical-align: top;">
          <div style="font-size: 28px; font-weight: 700; color: hsl(142,32%,28%);">${henCount}</div>
          <div style="font-size: 12px; color: hsl(22,12%,50%); margin-top: 2px;">aktiva höns 🐔</div>
        </td>
        <td style="padding: 10px 8px; vertical-align: top;">
          <div style="font-size: 28px; font-weight: 700; color: hsl(142,32%,28%);">${choresCount}</div>
          <div style="font-size: 12px; color: hsl(22,12%,50%); margin-top: 2px;">sysslor avklarade ✅</div>
        </td>
      </tr>
    </table>
  </div>

  <!-- Trend -->
  <div style="background: hsl(35,32%,97%); border-radius: 12px; padding: 16px 20px; margin: 0 0 20px;">
    <p style="font-size: 14px; color: hsl(22,12%,35%); margin: 0;">
      ${trendEmoji} <strong>Äggtrend:</strong> ${trendText} ${diaryLine}
    </p>
    <p style="font-size: 13px; color: hsl(22,12%,50%); margin: 6px 0 0;">
      🏆 Bästa dag: <strong>${bestDay}</strong>
    </p>
  </div>

  ${aiInsight ? `
  <!-- AI tip -->
  <div style="background: hsl(142,32%,96%); border-left: 4px solid hsl(142,32%,34%); border-radius: 0 12px 12px 0; padding: 16px 20px; margin: 0 0 24px;">
    <p style="font-size: 13px; color: hsl(142,32%,28%); margin: 0;">
      💡 <strong>Veckans tips:</strong> ${aiInsight}
    </p>
  </div>
  ` : ""}

  <a href="${APP_URL}/statistics" style="background-color: hsl(142,32%,34%); color: hsl(35,32%,97%); font-size: 15px; font-weight: 600; border-radius: 14px; padding: 14px 28px; text-decoration: none; display: inline-block;">
    Se detaljerad statistik →
  </a>

  <p style="font-size: 12px; color: #999; margin: 32px 0 0; line-height: 1.5;">
    Du får detta mejl varje måndag som Premium-medlem på Hönsgården. Vill du inte ha veckorapporter? Ändra i inställningarna i appen.
  </p>
</div>`;

      // 5. Queue email
      const messageId = `weekly-${user.user_id}-${todayStr}`;
      await supabase.rpc("enqueue_email", {
        queue_name: "transactional_emails",
        payload: {
          to: user.email,
          from: "Hönsgården <noreply@notify.honsgarden.se>",
          sender_domain: "notify.honsgarden.se",
          subject: `Din veckorapport: ${totalEggs} ägg 🥚 (${weekLabel})`,
          html,
          text: `Hej ${displayName}! Veckorapport ${weekLabel}: ${totalEggs} ägg, ${henCount} höns, ${choresCount} sysslor avklarade. ${trendText}. ${diaryLine} ${aiInsight || ""}`,
          purpose: "transactional",
          label: "weekly-report",
          message_id: messageId,
          queued_at: new Date().toISOString(),
        },
      });

      sent++;
    } catch (err) {
      console.error(`Failed for user ${user.user_id}:`, err);
    }
  }

  return new Response(JSON.stringify({ processed: sent }), {
    headers: { "Content-Type": "application/json" },
  });
});

function getSeason(date: Date): string {
  const m = date.getMonth();
  if (m >= 2 && m <= 4) return "vår";
  if (m >= 5 && m <= 7) return "sommar";
  if (m >= 8 && m <= 10) return "höst";
  return "vinter";
}
