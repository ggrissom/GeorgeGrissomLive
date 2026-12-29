import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { isAdminRequest } from "@/lib/auth";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const admin = searchParams.get("admin") === "1" && await isAdminRequest();
  if (!admin) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const inquiries = await prisma.bookingInquiry.findMany({ orderBy: { createdAt: "desc" } });
  return NextResponse.json(inquiries);
}

async function sendNotification(body: Record<string, unknown>) {
  const recipient = process.env.BOOKING_NOTIFICATION_EMAIL || "georgegrissom@gmail.com";
  const fields: Record<string, string> = {
    name: String(body.name || "Unknown"),
    email: String(body.email || "Not provided"),
    phone: String(body.phone || "Not provided"),
    requested_date: String(body.date || "Not provided"),
    venue_event: String(body.venue || "Not provided"),
    city_location: String(body.location || "Not provided"),
    event_type: String(body.eventType || "Not provided"),
    estimated_audience: String(body.audience || "Not provided"),
    budget_fee_range: String(body.budget || "Not provided"),
    message: String(body.message || "Not provided")
  };

  // Preferred path if a Resend key is ever configured in Vercel.
  if (process.env.RESEND_API_KEY) {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${process.env.RESEND_API_KEY}`
      },
      body: JSON.stringify({
        from: process.env.BOOKING_FROM_EMAIL || "GeorgeGrissom.com <onboarding@resend.dev>",
        to: [recipient],
        reply_to: body.email ? String(body.email) : undefined,
        subject: "IMPORTANT — New GeorgeGrissom.com Booking Inquiry",
        text: Object.entries(fields).map(([k, v]) => `${k}: ${v}`).join("\n")
      })
    });
    if (!res.ok) console.error("Booking email (Resend) failed", res.status, await res.text().catch(() => ""));
    return res.ok ? "sent" : `email_service_${res.status}`;
  }

  // FormSubmit requires a Referer from the site; a bare server-side fetch
  // without one is rejected (403 / "open this page through a web server"),
  // which is why no booking emails were arriving. The first submission also
  // triggers a one-time "Activate Form" email to the recipient.
  const notify = await fetch(`https://formsubmit.co/ajax/${encodeURIComponent(recipient)}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
      Referer: "https://georgegrissom.com/",
      Origin: "https://georgegrissom.com",
      "User-Agent": "Mozilla/5.0 (compatible; GeorgeGrissom.com booking form)"
    },
    body: JSON.stringify({
      _subject: "IMPORTANT — New GeorgeGrissom.com Booking Inquiry",
      _template: "table",
      _captcha: "false",
      _url: "https://georgegrissom.com/#booking",
      _replyto: body.email || "",
      important: "YES",
      submitted_at: new Date().toISOString(),
      ...fields
    })
  });
  const text = await notify.text().catch(() => "");
  let parsed: { success?: unknown; message?: unknown } = {};
  try { parsed = JSON.parse(text); } catch { /* non-JSON response */ }
  const message = String(parsed.message || "");
  if (!notify.ok || String(parsed.success) !== "true") {
    console.error("Booking email (FormSubmit) not delivered", notify.status, message || text.slice(0, 300));
    if (/activat/i.test(message)) return "activation_needed";
    return notify.ok ? "email_service_rejected" : `email_service_${notify.status}`;
  }
  return "sent";
}

export async function POST(request: Request) {
  const body = await request.json();

  const details = [
    body.message || "",
    "",
    `Location: ${body.location || "Not provided"}`,
    `Event type: ${body.eventType || "Not provided"}`,
    `Estimated audience: ${body.audience || "Not provided"}`,
    `Budget / fee range: ${body.budget || "Not provided"}`
  ].join("\n");

  const inquiry = await prisma.bookingInquiry.create({
    data: {
      name: body.name || "Unknown",
      email: body.email || null,
      phone: body.phone || null,
      date: body.date || null,
      venue: body.venue || null,
      message: details
    }
  });

  let notificationStatus = "not_sent";
  try {
    notificationStatus = await sendNotification(body);
  } catch (error) {
    console.error("Booking email notification error", error);
    notificationStatus = "email_service_error";
  }

  return NextResponse.json({ ...inquiry, notificationStatus });
}

export async function DELETE(request: Request) {
  if (!(await isAdminRequest())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Missing id" }, { status: 400 });
  await prisma.bookingInquiry.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
