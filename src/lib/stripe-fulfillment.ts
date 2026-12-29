import { prisma } from "@/lib/db";
import { digitalProductForSku } from "@/lib/digital-products";
import { isPaidCheckoutSession } from "@/lib/stripe-fulfillment-policy";

type CheckoutSessionLike = {
  id: string;
  payment_status?: string | null;
  amount_total?: number | null;
  client_reference_id?: string | null;
  customer_details?: { email?: string | null } | null;
  metadata?: Record<string, string> | null;
};

export async function fulfillCheckoutSession(session: CheckoutSessionLike) {
  if (!isPaidCheckoutSession(session)) {
    return { fulfilled: false, reason: "payment_not_paid" as const };
  }

  const metadata = session.metadata || {};
  const visitorId = metadata.visitorId || session.client_reference_id || "";
  const storedMetadata = { ...metadata, ...(visitorId ? { visitorId } : {}) };

  const updated = await prisma.payment.updateMany({
    where: { stripeSessionId: session.id },
    data: { status: "paid", metadata: storedMetadata }
  });

  if (updated.count === 0) {
    await prisma.payment.create({
      data: {
        type: metadata.type || "stripe_payment",
        amountCents: Number(session.amount_total || 0),
        stripeSessionId: session.id,
        status: "paid",
        metadata: storedMetadata
      }
    });
  }

  const cartSkus = (metadata.skus || metadata.sku || "")
    .split(",").map(sku => sku.trim()).filter(Boolean);
  const isDigital = metadata.type === "song_download" || metadata.type === "digital_cart" || metadata.type === "digital_product";
  if (isDigital && cartSkus.length > 0) {
    if (!visitorId) {
      return { fulfilled: false, reason: "missing_visitor_reference" as const };
    }
    for (const sku of cartSkus) {
      const product = digitalProductForSku(sku);
      if (!product || product.kind !== "track" || !product.immediateDownload) continue;
      const song = await prisma.song.findUnique({ where: { slug: product.trackSlug } });
      if (!song) continue;
      // One session can grant many songs; suffix keeps stripeSessionId unique per song.
      const sessionKey = cartSkus.length > 1 ? `${session.id}:${product.trackSlug}` : session.id;
      await prisma.songPurchase.upsert({
        where: { visitorId_songId: { visitorId, songId: song.id } },
        update: { stripeSessionId: sessionKey, amountCents: product.priceCents, customerEmail: session.customer_details?.email || null },
        create: { visitorId, songId: song.id, stripeSessionId: sessionKey, amountCents: product.priceCents, customerEmail: session.customer_details?.email || null }
      });
    }
  }

  if (metadata.requestId) {
    await prisma.request.updateMany({
      where: { stripeSessionId: session.id },
      data: { paymentStatus: "paid" }
    });
  }

  return { fulfilled: true as const };
}
