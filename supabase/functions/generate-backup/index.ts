import { readBundleAccess } from '../_shared/bundleEntitlement.ts';
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import JSZip from "https://esm.sh/jszip@3.10.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const TABLES_BY_USER = [
  "flocks",
  "hens",
  "hen_weighings",
  "egg_logs",
  "health_events",
  "breeding_pairs",
  "hatchings",
  "hatch_observations",
  "hatch_weeks",
  "hatch_sessions",
  "hen_photos",
  "feed_records",
  "transactions",
  "inventory_items",
  "inventory_transactions",
  "generated_reports",
  "daily_chores",
  "chore_completions",
];

type Photo = {
  bucket: "hen-photos" | "hatch-journal" | "hen-images";
  path: string;
  destination: string;
};

// Handoffs can carry a previous owner's signed portrait URL. Export only
// the current account's own object, never the URL, token or remote resource.
function portraitPath(value: unknown, base: string, owner: string, bird: string) {
  if (typeof value !== "string") return null;
  const clean = value.split(/[?#]/, 1)[0];
  for (const ext of ["jpg", "jpeg", "webp", "png"]) {
    const path = `${owner}/${bird}.${ext}`;
    if (clean === path || ["sign", "public"].some(mode =>
      clean === `${base}/storage/v1/object/${mode}/hen-images/${path}`)) return path;
  }
  return null;
}

function toCsv(rows: any[]): string {
  if (!rows || rows.length === 0) return "\uFEFF";
  const headers = Object.keys(rows[0]);
  const escape = (v: any) => {
    if (v === null || v === undefined) return "";
    let s = typeof v === "object" ? JSON.stringify(v) : String(v);
    s = s.replace(/"/g, '""');
    return /[;"\n,]/.test(s) ? `"${s}"` : s;
  };
  const lines = [headers.join(";"), ...rows.map((r) => headers.map((h) => escape(r[h])).join(";"))];
  return "\uFEFF" + lines.join("\n");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supaUser = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: { user }, error: userErr } = await supaUser.auth.getUser();
    if (userErr || !user) {
      return new Response(JSON.stringify({ error: "Invalid session" }), {
        status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const admin = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } });

    // Premium check
    const { data: profile } = await admin
      .from("profiles")
      .select("subscription_status, premium_expires_at, is_lifetime_premium")
      .eq("user_id", user.id)
      .maybeSingle();
    const isPremium = (await readBundleAccess(admin,user.id)).active || ( profile?.is_lifetime_premium ||
      (profile?.subscription_status === "premium" &&
        (!profile?.premium_expires_at || new Date(profile.premium_expires_at) > new Date())));
    if (!isPremium) {
      return new Response(JSON.stringify({ error: "Premium krävs för komplett backup." }), {
        status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Rate limit: 1 / 24h
    const { data: count } = await admin.rpc("count_user_backups_today", { _uid: user.id });
    if ((count ?? 0) >= 1) {
      return new Response(JSON.stringify({ error: "Du har redan skapat en backup idag. Försök igen om 24 timmar." }), {
        status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Create row
    const { data: backup, error: insErr } = await admin
      .from("backup_exports")
      .insert({ user_id: user.id, status: "generating" })
      .select()
      .single();
    if (insErr || !backup) throw new Error(insErr?.message ?? "Kunde inte skapa backup-rad");

    try {
      const zip = new JSZip();
      const root = zip.folder(`honsgarden-backup-${new Date().toISOString().split("T")[0]}`)!;
      const dataFolder = root.folder("data")!;

      // Profile (sanitized)
      const { data: profileRow, error: profileError } = await admin
        .from("profiles")
        .select("user_id, email, display_name, created_at, subscription_status, premium_expires_at")
        .eq("user_id", user.id)
        .maybeSingle();
      if (profileError || !profileRow) throw new Error("Profilen kunde inte exporteras");
      dataFolder.file("profil.json", JSON.stringify([profileRow], null, 2));
      dataFolder.file("profil.csv", toCsv([profileRow]));

      const photos = new Map<string, Photo>();
      const addPhoto = (photo: Photo) => {
        const key = photo.bucket + "/" + photo.path;
        if (!photos.has(key)) photos.set(key, photo);
      };
      const birds = new Set<string>();
      const batches = new Set<string>();
      const reports: any[] = [];
      // All user tables
      for (const table of TABLES_BY_USER) {
        // PostgREST caps each response at 1000 rows; page so large farms get a complete backup.
        const rows: any[] = [];
        for (let from = 0; ; from += 1000) {
          const query = admin.from(table).select("*").eq("user_id", user.id);
          const ordered = table === "hen_weighings"
            ? query.order("weighed_on").order("hen_id") : query.order("id");
          const page = await ordered.range(from, from + 999);
          if (page.error || !page.data) throw new Error(`Tabellen ${table} kunde inte exporteras`);
          for (const row of page.data) {
            if (row.user_id !== user.id) throw new Error("Kontot för en post kunde inte verifieras.");
            if (table === "hens") {
              birds.add(row.id);
              const path = portraitPath(row.image_url, supabaseUrl, user.id, row.id);
              if (path) addPhoto({ bucket: "hen-images", path, destination: "portraits/" + path.split("/")[1] });
              row.image_url = path;
            }
            if (table === "hatchings") batches.add(row.id);
            // An editor can have uploaded an album photo for another farmer's bird.
            if (table === "hen_photos" && !birds.has(row.hen_id)) continue;
            if ((table === "hen_weighings" && !birds.has(row.hen_id)) ||
                (["hatch_observations", "hatch_weeks"].includes(table) && !batches.has(row.hatch_id))) {
              throw new Error("Flocken eller kullen ändrades under exporten. Försök igen senare.");
            }
            if (table === "hatch_observations" && row.photo_path != null) {
              const path = `${user.id}/${row.hatch_id}/${row.id}.jpg`;
              if (row.photo_path !== path) throw new Error("En bildreferens i äggkartan kunde inte verifieras.");
              addPhoto({ bucket: "hatch-journal", path, destination: `hatch-journal/${row.hatch_id}/${row.id}.jpg` });
            }
            if (table === "hen_photos") {
              const reference = String(row.file_path || row.photo_url || "");
              const legacyPrefix = `${supabaseUrl}/storage/v1/object/public/hen-photos/`;
              const path = reference.startsWith(legacyPrefix) ? reference.slice(legacyPrefix.length) : reference;
              const segments = path.split("/");
              if (segments[0] !== user.id || segments.length < 2 || segments.length > 3 ||
                  (segments.length === 3 && segments[1] !== row.hen_id) ||
                  segments.some(part => !part || part === "." || part === ".." || /[%\\?#]/.test(part))) {
                throw new Error("En bildreferens kunde inte verifieras");
              }
              row.file_path = row.photo_url = path;
              addPhoto({ bucket: "hen-photos", path, destination: `photos/${row.hen_id}/${row.id}-${segments.at(-1)}` });
            }
            rows.push(row);
          }
          if (page.data.length < 1000) break;
        }
        if (table === "generated_reports") reports.push(...rows.filter(row => row.status === "completed"));
        dataFolder.file(`${table}.json`, JSON.stringify(rows, null, 2));
        dataFolder.file(`${table}.csv`, toCsv(rows));
      }

      // Only referenced files. Deleted batches and interrupted uploads are not
      // part of the backup. Never mark an incomplete archive as complete.
      for (const { bucket, path, destination } of photos.values()) {
        const { data: blob, error } = await supaUser.storage.from(bucket).download(path);
        if (error || !blob || !blob.size) {
          const kind = bucket === "hatch-journal" ? "äggkartan" : bucket === "hen-images" ? "fågelprofilen" : "fotoalbumet";
          throw new Error(`En bild från ${kind} saknas eller kunde inte hämtas. Ingen ZIP-fil skapades.`);
        }
        root.file(destination, new Uint8Array(await blob.arrayBuffer()));
      }

      const reportsFolder = root.folder("reports")!;
      for (const report of reports) {
        const path = `${user.id}/${report.id}.pdf`;
        if (report.file_path !== path) throw new Error("En rapportfil kunde inte verifieras");
        const { data: blob, error } = await supaUser.storage.from("reports").download(path);
        if (error || !blob) throw new Error("En rapport kunde inte exporteras");
        const title = (report.title || "rapport").replace(/[^a-z0-9-_]/gi, "_");
        reportsFolder.file(`${title}-${report.id}.pdf`, new Uint8Array(await blob.arrayBuffer()));
      }

      // README
      const readme = `Hönsgården – Säkerhetskopia
Exporterad: ${new Date().toLocaleString("sv-SE")}
Användare: ${profileRow?.email ?? user.id}

Innehåll:
- data/        En .json och .csv per tabell (hönor, ägg, hälsohändelser, m.m.).
- photos/      Egna albumfoton per fågel (hen_id).
- portraits/   Egna profilbilder per fågel (hen_id).
- hatch-journal/ Bilder från äggkartan per kull (hatch_id) och observation (id).
- reports/     PDF-rapporter du har genererat.

Bilderna hör till det här kontots fåglar och kullar. Länkar till andra ägares bilder följer inte med.
Samma bildfil sparas bara en gång. Fotomappar finns endast när de innehåller bilder.

CSV-format:
- UTF-8 med BOM (öppnas direkt i Excel).
- Semikolon (;) som separator.
- Datum i ISO-format YYYY-MM-DD.

Backupen lagras i 7 dagar och raderas sedan automatiskt.

Frågor? info@auroramedia.se
`;
      root.file("README.txt", readme);

      const zipBuf = await zip.generateAsync({ type: "uint8array", compression: "DEFLATE" });
      const path = `${user.id}/${backup.id}.zip`;

      const { error: upErr } = await admin.storage.from("backups").upload(path, zipBuf, {
        contentType: "application/zip",
        upsert: true,
      });
      if (upErr) throw upErr;

      const expiresAt = new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString();
      const { error: completionError } = await admin
        .from("backup_exports")
        .update({
          status: "completed",
          file_path: path,
          file_size_bytes: zipBuf.byteLength,
          generated_at: new Date().toISOString(),
          expires_at: expiresAt,
        })
        .eq("id", backup.id);
      if (completionError) throw new Error("Backupens status kunde inte sparas");

      return new Response(JSON.stringify({ success: true, backup_id: backup.id }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    } catch (err) {
      console.error("[generate-backup] failed:", err);
      await admin
        .from("backup_exports")
        .update({ status: "failed", error_message: (err as Error).message })
        .eq("id", backup.id);
      throw err;
    }
  } catch (err) {
    console.error("[generate-backup] error:", err);
    return new Response(JSON.stringify({ error: (err as Error).message || "Internal error" }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
