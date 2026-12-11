export const CUSTOMER_UPDATED_EVENT = "rosinelda:customer-updated";

export type CustomerNotice = { name: string } | null;

export function notifyCustomerChange(customer: CustomerNotice) {
  window.dispatchEvent(new CustomEvent<CustomerNotice>(CUSTOMER_UPDATED_EVENT, { detail: customer }));
}
