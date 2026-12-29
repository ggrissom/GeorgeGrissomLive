import { NextResponse } from "next/server";
import { fulfillCheckoutSession } from "@/lib/stripe-fulfillment";
import { isPaidCheckoutSession } from "@/lib/stripe-fulfillment-policy";
import { stripeSecretKey } from "@/lib/stripe-key";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const sessionId = url.searchParams.get("session_id");
  const site = process.env.NEXT_PUBLIC_SITE_URL || url.origin;

  if (!sessionId || !stripeSecretKey()) {
    return NextResponse.redirect(`${site}/?purchase=error`);
  }

  const Stripe = (await import("stripe")).default;
  const stripe = new Stripe(stripeSecretKey());
  const session: any = await stripe.checkout.sessions.retrieve(sessionId).catch(() => null);

  if (!isPaidCheckoutSession(session)) {
    return NextResponse.redirect(`${site}/?purchase=error`);
  }

  // Webhooks remain the canonical fulfillment path. This shared, idempotent
  // fallback prevents a fast Checkout redirect from racing the webhook.
  const result = await fulfillCheckoutSession(session);
  if (!result.fulfilled) {
    return NextResponse.redirect(`${site}/?purchase=error`);
  }

  return NextResponse.redirect(`${site}/checkout/success?session_id=${encodeURIComponent(sessionId)}`);
}
