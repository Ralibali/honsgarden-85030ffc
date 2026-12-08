import { stripeAccessActive, stripePeriodEnd } from "./stripeBilling.ts";

// Only subscriptions attached to a verified customer and a Hönsgården price are passed here.
export function stripeEntitlement(subscriptions: Parameters<typeof stripeAccessActive>[0][], now = new Date()) {
  let entitled = false;
  let periodEnd: string | null = null;
  for (const subscription of subscriptions) {
    if (!stripeAccessActive(subscription, now)) continue;
    entitled = true;
    const end = stripePeriodEnd(subscription);
    if (end && (!periodEnd || end > periodEnd)) periodEnd = end;
  }
  return { entitled, periodEnd };
}
