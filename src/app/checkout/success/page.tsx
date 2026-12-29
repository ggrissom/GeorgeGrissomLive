import { digitalProductForSku } from "@/lib/digital-products";
import { fulfillCheckoutSession } from "@/lib/stripe-fulfillment";
import { isPaidCheckoutSession } from "@/lib/stripe-fulfillment-policy";
import DownloadAll from "./download-all";
import { stripeSecretKey } from "@/lib/stripe-key";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export default async function CheckoutSuccess({ searchParams }: { searchParams: Promise<{ session_id?: string }> }) {
  const { session_id: sessionId } = await searchParams;
  let items: { title: string; priceCents: number; slug: string | null; immediate: boolean }[] = [];
  let paid = false;
  if (sessionId && stripeSecretKey()) {
    const Stripe = (await import("stripe")).default;
    const stripe = new Stripe(stripeSecretKey());
    const session: any = await stripe.checkout.sessions.retrieve(sessionId).catch(() => null);
    if (session && isPaidCheckoutSession(session)) {
      paid = true;
      await fulfillCheckoutSession(session);
      const skus = String(session.metadata?.skus || session.metadata?.sku || "").split(",").filter(Boolean);
      items = skus.map(sku => digitalProductForSku(sku)).filter(Boolean).map(p => ({
        title: p!.title, priceCents: p!.priceCents,
        slug: p!.immediateDownload && p!.trackSlug ? p!.trackSlug : null,
        immediate: p!.immediateDownload
      }));
    }
  }
  const slugs = items.map(i => i.slug).filter((s): s is string => !!s);
  return (
    <main style={{minHeight:"100vh",background:"#0d1422",color:"#fff",fontFamily:"Inter,system-ui,sans-serif",padding:"48px 20px"}}>
      <div style={{maxWidth:760,margin:"0 auto",display:"grid",gap:20}}>
        <p style={{color:"#ffd60a",letterSpacing:".14em",fontSize:12,margin:0}}>GEORGE GRISSOM · MUSIC STORE</p>
        <h1 style={{margin:0,fontSize:40}}>{paid ? "✓ Purchase complete" : "Payment not verified"}</h1>
        {paid ? <>
          <p style={{color:"#c7cfda"}}>One payment, everything below is yours. Stripe emailed your receipt/invoice. Downloads are the original lossless WAVs.</p>
          <DownloadAll slugs={slugs} />
          {items.map(item => (
            <article key={item.title} style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:16,border:"1px solid rgba(255,255,255,.14)",background:"#121b2d",padding:18,borderRadius:10}}>
              <div><strong style={{fontSize:18}}>{item.title}</strong><div style={{color:"#8f99aa"}}>${(item.priceCents/100).toFixed(2)}{item.immediate ? " · WAV download" : " · pre-order — delivered when the album is finished"}</div></div>
              {item.slug && <a href={`/api/download/${encodeURIComponent(item.slug)}`} style={{border:"2px solid #ffd60a",boxShadow:"0 0 16px rgba(255,214,10,.6)",color:"#ffe45e",padding:"12px 18px",fontWeight:800,textDecoration:"none",borderRadius:8,whiteSpace:"nowrap"}}>⬇ Download WAV</a>}
            </article>
          ))}
        </> : <p style={{color:"#c7cfda"}}>We could not verify a completed payment for this link. If you were charged, check your email receipt or contact George — no download was granted from an unverified payment.</p>}
        <a href="/#music" style={{color:"#ffd60a",fontWeight:700}}>← Continue shopping</a>
      </div>
    </main>
  );
}
