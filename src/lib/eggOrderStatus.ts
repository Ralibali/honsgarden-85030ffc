export type EggOrderState = {
  status?: string | null;
  payment_status?: string | null;
  picked_up_at?: string | null;
  cancelled_at?: string | null;
};

const closedStatuses = new Set(['cancelled', 'no_show', 'refunded']);

/** A refund is settled money, never a new outstanding payment. */
export function isEggPaymentDue(order: EggOrderState): boolean {
  return order.payment_status === 'unpaid'
    && order.status !== 'paid'
    && !closedStatuses.has(order.status ?? '')
    && !order.cancelled_at;
}

export function isUnpaidEggPickup(order: EggOrderState): boolean {
  return Boolean(order.picked_up_at) && isEggPaymentDue(order);
}

export function canChangeEggPickup(order: EggOrderState): boolean {
  return !closedStatuses.has(order.status ?? '')
    && order.status !== 'picked_up'
    && !order.picked_up_at
    && !order.cancelled_at;
}
