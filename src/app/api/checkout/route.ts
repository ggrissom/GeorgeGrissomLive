import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { ensureVisitorId, getVisitorId, setVisitorCookie } from "@/lib/jukebox-access";
import { DIGITAL_SALES_LIVE, digitalProductForSku, purchasableTrackForSlug, validateCart } from "@/lib/digital-products";
import { stripeSecretKey } from "@/lib/stripe-key";

function digitalCheckoutResponse(
  product: NonNullable<ReturnType<typeof digitalProductForSku>>,
  visitorId: string,
  existingVisitorId: string | null
) {
  if (!product.stripePaymentLinkUrl) {
    return NextResponse.json({ error: "Digital checkout is not configured" }, { status: 503 });
  }

  const checkoutUrl = new URL(product.stripePaymentLinkUrl);
  checkoutUrl.searchParams.set("client_reference_id", visitorId);
  const response = NextResponse.json({ checkoutUrl: checkoutUrl.toString() });
  if (!existingVisitorId) setVisitorCookie(response, visitorId);
  return response;
}

export async function POST(request: Request) {
  const body = await request.json();
  const requestedType = String(body.type || "tip");
  const requestedSku = typeof body.sku === "string" ? body.sku : "";
  const existingVisitorId = await getVisitorId();
  const visitorId = ensureVisitorId(existingVisitorId);

  const requestedSkus: string[] = Array.isArray(body.skus)
    ? body.skus.filter((sku: unknown): sku is string => typeof sku === "string")
    : requestedSku ? [requestedSku] : [];

  if (requestedSkus.length > 0) {
    if (!DIGITAL_SALES_LIVE) {
      return NextResponse.json({ error: "Digital sales are being activated" }, { status: 503 });
    }
    // Prices, availability and duplicates are validated server-side from the catalog.
    const cart = validateCart(requestedSkus);
    if (!cart.ok) {
      return NextResponse.json({ error: cart.errors[0] || "Cart is not valid", errors: cart.errors, warnings: cart.warnings }, { status: 409 });
    }
    for (const product of cart.products) {
      if (product.kind === "track") {
        const song = await prisma.song.findUnique({ where: { slug: product.trackSlug } });
        if (!song) return NextResponse.json({ error: "Song not found" }, { status: 404 });
      }
    }

    if (!stripeSecretKey()) {
      // Fallback only when Stripe sessions cannot be created: single-item payment link.
      if (cart.products.length === 1) return digitalCheckoutResponse(cart.products[0], visitorId, existingVisitorId);
      return NextResponse.json({ error: "Digital checkout is not configured" }, { status: 503 });
    }

    const Stripe = (await import("stripe")).default;
    const stripe = new Stripe(stripeSecretKey());
    const site = process.env.NEXT_PUBLIC_SITE_URL || new URL(request.url).origin;
    const skus = cart.products.map(product => product.sku);
    const metadata: Record<string, string> = {
      type: "digital_cart",
      visitorId,
      skus: skus.join(","),
      sku: skus[0]
    };

    // ONE Checkout Session / one payment for the whole cart. No payment_method_types
    // restriction, so Stripe's automatic methods (incl. Apple Pay) stay enabled.
    let session;
    try {
      session = await stripe.checkout.sessions.create({
      mode: "payment",
      line_items: cart.products.map(product => ({ price: product.stripePriceId, quantity: 1 })),
      client_reference_id: visitorId,
      success_url: `${site}/purchase-complete?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${site}/#music`,
      metadata,
      payment_intent_data: { metadata },
        invoice_creation: { enabled: true }
      });
    } catch (error) {
      console.error("Stripe cart checkout failed", error);
      if (cart.products.length === 1) return digitalCheckoutResponse(cart.products[0], visitorId, existingVisitorId);
      return NextResponse.json({ error: "Cart checkout is temporarily unavailable — Stripe key needs attention in Vercel. Single songs can still be bought one at a time." }, { status: 503 });
    }

    await prisma.payment.create({
      data: { type: "digital_cart", amountCents: cart.totalCents, status: "created", stripeSessionId: session.id, metadata }
    });

    const response = NextResponse.json({ checkoutUrl: session.url, totalCents: cart.totalCents, warnings: cart.warnings });
    if (!existingVisitorId) setVisitorCookie(response, visitorId);
    return response;
  }

  // Existing non-digital payment path (tips/requests) remains intact.
  const type = requestedType;
  const amountCents = Math.max(25, Number(body.amountCents || 25));
  const label = String(body.label || "George Grissom Live");
  const metadata: Record<string, string> = { type, visitorId };

  if (!stripeSecretKey()) {
    const payment = await prisma.payment.create({
      data: { type, amountCents, status: "demo_no_stripe", metadata }
    });
    const response = NextResponse.json({ demoMode: true, payment, message: "Stripe is not configured." });
    if (!existingVisitorId) setVisitorCookie(response, visitorId);
    return response;
  }

  const Stripe = (await import("stripe")).default;
  const stripe = new Stripe(stripeSecretKey());
  const site = process.env.NEXT_PUBLIC_SITE_URL || "https://georgegrissom.com";

  const session = await stripe.checkout.sessions.create({
    mode: "payment",
    line_items: [{
      price_data: {
        currency: "usd",
        product_data: { name: label, metadata },
        unit_amount: amountCents
      },
      quantity: 1
    }],
    success_url: `${site}/?paid=1&type=${encodeURIComponent(type)}`,
    cancel_url: `${site}/?canceled=1`,
    metadata
  });

  await prisma.payment.create({
    data: { type, amountCents, status: "created", stripeSessionId: session.id, metadata }
  });

  const response = NextResponse.json({ checkoutUrl: session.url });
  if (!existingVisitorId) setVisitorCookie(response, visitorId);
  return response;
}
