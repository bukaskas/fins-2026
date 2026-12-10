import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";

import { cancelLapsedHolds, expirePastDates } from "@/lib/bookings/lifecycle";
import { sendReleasedHoldEmails } from "@/lib/bookings/guest-emails";

// Expires bookings still open after their visit date, then cancels bookings
// whose 24h WAITING_PAYMENT window has elapsed.
//
// Wire any scheduler to call this on an interval (e.g. hourly):
//   GET ${SERVER_URL}/api/cron/cancel-expired-bookings
//   Authorization: Bearer ${CRON_SECRET}
//
// This endpoint is the primary guarantee. It runs hourly from 05:00 to 21:00
// UTC (07:00–23:00 Cairo in winter), not overnight: every run wakes the Neon
// compute, and skipping the quiet hours lets it scale to zero (see vercel.json).
// The bookings list no longer sweeps on read: doing writes plus cache
// revalidation inside a render is unsupported in the App Router, so a booking
// can sit in WAITING_PAYMENT for up to an hour past its deadline before this
// flips it, or until the first morning run overnight. The guest page
// (getBookingById) still expires a lapsed window when it is opened. In production CRON_SECRET is required; without it the endpoint
// refuses to run (open only as a dev convenience).
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret && process.env.NODE_ENV === "production") {
    return NextResponse.json(
      { error: "CRON_SECRET is not configured" },
      { status: 503 },
    );
  }
  if (secret && req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    // Past dates first: an unpaid hold whose day is already over expires
    // quietly instead of cancelling and emailing a "released your spot" note.
    const expired = await expirePastDates();
    const canceled = await cancelLapsedHolds();
    if (canceled + expired > 0) revalidatePath("/bookings", "layout");
    // Covers rows expired here and rows expired earlier on a staff page load,
    // which never sends mail itself.
    const released = await sendReleasedHoldEmails();
    return NextResponse.json({ ok: true, expired, canceled, released });
  } catch (error) {
    console.error("[cron] cancel-expired-bookings failed", error);
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : String(error) },
      { status: 500 },
    );
  }
}
