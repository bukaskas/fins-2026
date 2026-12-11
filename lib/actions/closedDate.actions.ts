"use server";

import { prisma } from "@/db/prisma";
import { addMonths } from "date-fns";
import { requireCapability } from "@/lib/auth-guard";
import { upsertClosedDate } from "@/lib/closed-dates";
import { unstable_cache } from "next/cache";
import { dateKeyInCairo, utcMidnightFromKey, type DateKey } from "@/lib/date-keys";
import {
  PUBLIC_CALENDAR_REVALIDATE_SECONDS,
  PUBLIC_CALENDAR_TAG,
  invalidatePublicCalendar,
} from "@/lib/public-calendar";

// One cache entry per Cairo day. Dates come back as ISO strings because the
// data cache stores JSON.
const cachedPublicClosedDates = unstable_cache(
  async (fromKey: DateKey) => {
    const start = utcMidnightFromKey(fromKey);
    const rows = await prisma.closedDate.findMany({
      where: { date: { gte: start, lte: addMonths(start, 6) } },
      orderBy: { date: "asc" },
      select: { date: true },
    });
    return rows.map((row) => row.date.toISOString());
  },
  ["public-closed-dates"],
  { tags: [PUBLIC_CALENDAR_TAG], revalidate: PUBLIC_CALENDAR_REVALIDATE_SECONDS },
);

/**
 * Closed dates from Cairo today for six months, for guest pages. Cached, so
 * anonymous traffic doesn't wake the database. Open to anyone: it only
 * returns dates.
 */
export async function getPublicClosedDates() {
  try {
    const isoDates = await cachedPublicClosedDates(dateKeyInCairo());
    return {
      success: true as const,
      data: isoDates.map((iso) => ({ date: new Date(iso) })),
    };
  } catch (error) {
    console.error("Error fetching public closed dates:", error);
    return { success: false as const, message: "Failed to fetch closed dates." };
  }
}

export async function getClosedDates(from?: Date, to?: Date) {
  try {
    const now = new Date();
    const start = from ?? new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    const end = to ?? addMonths(start, 6);

    const rows = await prisma.closedDate.findMany({
      where: { date: { gte: start, lte: end } },
      orderBy: { date: "asc" },
    });

    return { success: true as const, data: rows };
  } catch (error) {
    console.error("Error fetching closed dates:", error);
    return { success: false as const, message: "Failed to fetch closed dates." };
  }
}

export async function addClosedDate(date: Date, reason?: string) {
  await requireCapability("bookings:manage");
  try {
    await upsertClosedDate(date, reason);
    return { success: true as const, message: "Date closed successfully." };
  } catch (error) {
    console.error("Error closing date:", error);
    return { success: false as const, message: "Failed to close date." };
  }
}

export async function removeClosedDate(date: Date) {
  await requireCapability("bookings:manage");
  try {
    const normalized = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
    await prisma.closedDate.delete({ where: { date: normalized } });
    invalidatePublicCalendar();
    return { success: true as const, message: "Date re-opened successfully." };
  } catch (error) {
    console.error("Error re-opening date:", error);
    return { success: false as const, message: "Failed to re-open date." };
  }
}
