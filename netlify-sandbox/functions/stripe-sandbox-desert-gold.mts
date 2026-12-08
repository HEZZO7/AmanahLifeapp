import { netlifyFulfillment } from "../netlify-fulfillment.ts";

const base = "/stripe-sandbox-desert-gold";
export const config = {
  path: ["/stripe-sandbox-desert-gold", "/stripe-sandbox-desert-gold/healthz",
    "/stripe-sandbox-desert-gold/download/:token", "/stripe-sandbox-desert-gold/archive/:token/:part"],
};

export default function handler(request: Request, context: Parameters<typeof netlifyFulfillment>[1]) {
  return netlifyFulfillment(request, context, false, base);
}
