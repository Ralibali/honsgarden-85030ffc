import { digitalRateLimitAllows } from "./digitalProduct.ts";

type RateLimitClient = Parameters<typeof digitalRateLimitAllows>[0];

/**
 * Spärrar för den publika ångerfunktionen. Uppslaget svarar på om en
 * e-postadress hör till ett ordernummer, så det får inte gå att gissa i stor
 * skala. Per IP, per ordernummer och ett globalt tak, eftersom IP-rubriker
 * går att förfalska. Stänger vid databasfel.
 */
export async function withdrawalRateLimitAllows(
  admin: RateLimitClient,
  input: { action: string; ip: string | null; orderNumber: string | null },
): Promise<boolean> {
  const action = input.action === "submit" ? "submit" : "lookup";
  const checks = [
    { scope: `withdrawal-${action}-ip`, value: input.ip ?? "unknown", max: 20, windowMinutes: 10 },
    { scope: "withdrawal-all", value: "all", max: 300, windowMinutes: 10 },
  ];
  if (input.orderNumber) {
    checks.push({ scope: "withdrawal-order", value: input.orderNumber, max: 10, windowMinutes: 60 });
  }
  for (const check of checks) {
    if (!(await digitalRateLimitAllows(admin, check))) return false;
  }
  return true;
}
