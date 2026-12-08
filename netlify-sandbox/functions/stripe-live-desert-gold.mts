import { netlifyFulfillment } from "../netlify-fulfillment.ts";

const base = "/stripe-live-desert-gold";
export const config = {
  path: ["/stripe-live-desert-gold", "/stripe-live-desert-gold/healthz",
    "/stripe-live-desert-gold/download/:token", "/stripe-live-desert-gold/archive/:token/:part"],
};

export default function handler(request: Request, context: Parameters<typeof netlifyFulfillment>[1]) {
  return netlifyFulfillment(request, context, true, base);
}
