// Släpper in schemalagda anrop från databasen, och servern själv.
//
// Databasens invoke_cron_function() skapar en engångskod för varje anrop och
// skickar den i x-cron-ticket. Koden löses in här. Den gäller en gång, för en
// funktion, i tio minuter. Så behöver inga jobb bära en nyckel.
//
// Äldre jobb som skickar CRON_SECRET fungerar som förut, se cronAuth.ts.
import { createClient } from "npm:@supabase/supabase-js@2.57.2";
import { cronRequestAllowed } from "./cronAuth.ts";

const TICKET = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

export async function scheduledCallAllowed(req: Request, edgeFunction: string): Promise<boolean> {
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  if (cronRequestAllowed(req.headers, { cronSecret: Deno.env.get("CRON_SECRET"), serviceRoleKey })) return true;

  const ticket = req.headers.get("x-cron-ticket") ?? "";
  if (!TICKET.test(ticket) || !serviceRoleKey) return false;

  const supabase = createClient(Deno.env.get("SUPABASE_URL") ?? "", serviceRoleKey, {
    auth: { persistSession: false },
  });
  const { data, error } = await supabase.rpc("claim_cron_ticket", { _ticket: ticket, _function: edgeFunction });
  if (error) console.error("claim_cron_ticket", error.message);
  return data === true;
}
