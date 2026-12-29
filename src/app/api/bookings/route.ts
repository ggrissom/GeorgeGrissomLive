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

  // No server email provider configured. FormSubmit rejects requests from
  // the hosting provider's servers (403), so the browser sends the email
  // notification after this API saves the inquiry (see site-shell.tsx).
  return "client_notification";
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const name = typeof body?.name === "string" ? body.name.trim() : "";
  const email = typeof body?.email === "string" ? body.email.trim() : "";
  const phone = typeof body?.phone === "string" ? body.phone.trim() : "";
  if (!name || !email || !phone || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json(
      { error: "Name, a valid email, and phone are required." },
      { status: 400 }
    );
  }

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
      name,
      email,
      phone,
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
