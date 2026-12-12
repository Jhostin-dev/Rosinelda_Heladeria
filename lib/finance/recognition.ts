// Shared SQL for the public_orders alias p used by finance and operations.
export const confirmedOnline = "p.status IN ('confirmed','preparing','ready','delivered')";
export const recognizedOnline = confirmedOnline + " AND p.payment_method='card' AND p.payment_status='authorized' AND EXISTS (SELECT 1 FROM public_order_payments recorded WHERE recorded.order_id=p.id AND recorded.method='card' AND recorded.status='authorized')";
export const onlineAccountingDate = "COALESCE(p.confirmed_at,p.created_at)";
