import type Stripe from "https://esm.sh/stripe@18.5.0";
import { isPlusSubscription } from "./stripeBilling.ts";

type Identity = { id: string; email?: string | null };

export async function verifiedCustomers(stripe: Stripe, user: Identity, savedId: string | null | undefined, prices: string[]) {
  const ids = new Set<string>();
  let needsReview = false;

  async function inspect(customer: Stripe.Customer, saved: boolean) {
    if (customer.metadata.billing_app && customer.metadata.billing_app !== "honsgarden") {
      if (saved) needsReview = true;
      return;
    }
    const owner = customer.metadata.supabase_user_id;
    if (owner) {
      if (owner === user.id) ids.add(customer.id);
      else if (saved) needsReview = true;
      return;
    }
    if (saved) {
      // A legacy customer without account metadata can still carry a server-issued
      // account ID on a subscription for this app's own product.
      for await (const subscription of stripe.subscriptions.list({ customer: customer.id, status: "all", limit: 100 })) {
        if (isPlusSubscription(subscription, prices) && subscription.metadata.supabase_user_id === user.id) {
          ids.add(customer.id);
          return;
        }
      }
    }
    needsReview = true;
  }

  if (savedId) {
    try {
      const customer = await stripe.customers.retrieve(savedId);
      if (!customer.deleted) await inspect(customer, true);
    } catch (error) {
      if ((error as {code?: string}).code !== "resource_missing") throw error;
    }
  }
  if (savedId && ids.has(savedId)) return { ids: [savedId], needsReview: false };
  if (user.email) {
    for await (const customer of stripe.customers.list({ email: user.email, limit: 100 })) {
      if (customer.id !== savedId) await inspect(customer, false);
    }
  }
  return { ids: [...ids], needsReview };
}

export async function listPlusSubscriptions(stripe: Stripe, customerIds: string[], prices: string[]) {
  const subscriptions: Stripe.Subscription[] = [];
  for (const customer of new Set(customerIds)) {
    for await (const subscription of stripe.subscriptions.list({ customer, status: "all", limit: 100 })) {
      if (isPlusSubscription(subscription, prices)) subscriptions.push(subscription);
    }
  }
  return subscriptions;
}
