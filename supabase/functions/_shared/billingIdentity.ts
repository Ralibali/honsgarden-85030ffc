import { isPlusSubscription } from "./stripeBilling.ts";

type Customer = { id: string; deleted?: false; metadata: Record<string, string> };
type ProductSubscription = Parameters<typeof isPlusSubscription>[0] & { metadata: Record<string, string> };

type BillingReader<S extends ProductSubscription> = {
  customers: {
    retrieve(id: string): PromiseLike<Customer | { id: string; deleted: true }>;
    list(query: { email: string; limit: number }): AsyncIterable<Customer>;
  };
  subscriptions: {
    list(query: { customer: string; status: "all"; limit: number }): AsyncIterable<S>;
  };
};

type Identity = { id: string; email?: string | null };

export async function verifiedCustomers<S extends ProductSubscription>(stripe: BillingReader<S>, user: Identity, savedId: string | null | undefined, prices: string[]) {
  const ids = new Set<string>();
  let needsReview = false;

  async function inspect(customer: Customer, saved: boolean) {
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
      if ("metadata" in customer) await inspect(customer, true);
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

export async function listPlusSubscriptions<S extends ProductSubscription>(stripe: BillingReader<S>, customerIds: string[], prices: string[]) {
  const subscriptions: S[] = [];
  for (const customer of new Set(customerIds)) {
    for await (const subscription of stripe.subscriptions.list({ customer, status: "all", limit: 100 })) {
      if (isPlusSubscription(subscription, prices)) subscriptions.push(subscription);
    }
  }
  return subscriptions;
}
