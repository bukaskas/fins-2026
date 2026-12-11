import "server-only";

import { revalidateTag } from "next/cache";

// Closed dates and public events feed the guest-facing day-use page and
// booking calendar. Those are hit by every visitor, crawler and link preview,
// and each uncached read wakes the Neon compute, so the reads are cached in
// the Next data cache under this tag and every write invalidates it.
//
// The cache only feeds what guests see. The booking guard in createBooking
// and staff pages still read the database directly.
export const PUBLIC_CALENDAR_TAG = "public-calendar";

// Backstop for writes made outside the app (Prisma Studio, scripts). App
// writes invalidate at once through invalidatePublicCalendar().
export const PUBLIC_CALENDAR_REVALIDATE_SECONDS = 6 * 60 * 60;

/** Call after any write to ClosedDate or SpecialEvent. */
export function invalidatePublicCalendar() {
  // expire: 0 drops the entry now instead of serving it stale once more, and
  // unlike updateTag it also works from route handlers (payment webhook).
  revalidateTag(PUBLIC_CALENDAR_TAG, { expire: 0 });
}
