// Must match the check constraint in the work_orders migration.
export const ORDER_STATUSES = ['accepted', 'in_progress', 'waiting_parts', 'ready', 'delivered'] as const
export type OrderStatus = (typeof ORDER_STATUSES)[number]

/** The usual next step, shown as the big button on the order page. */
export const NEXT_STATUS: Record<OrderStatus, OrderStatus | null> = {
  accepted: 'in_progress',
  in_progress: 'ready',
  waiting_parts: 'in_progress',
  ready: 'delivered',
  delivered: null,
}

/** Badge colors per status. */
export const STATUS_STYLES: Record<OrderStatus, string> = {
  accepted: 'bg-slate-100 text-slate-800 border-slate-300',
  in_progress: 'bg-blue-50 text-blue-800 border-blue-300',
  waiting_parts: 'bg-amber-50 text-amber-900 border-amber-300',
  ready: 'bg-emerald-50 text-emerald-800 border-emerald-300',
  delivered: 'bg-muted text-muted-foreground border-border',
}

export const ITEM_TYPES = ['service', 'part'] as const
export type ItemType = (typeof ITEM_TYPES)[number]
