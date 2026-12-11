"use client";
import * as React from "react";
import { z } from "zod";
import { useRouter } from "next/navigation";
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { format } from "date-fns";
import { useForm } from "@tanstack/react-form";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { createBooking } from "@/lib/actions/booking.actions";
import { getPublicClosedDates } from "@/lib/actions/closedDate.actions";
import { getPublicSpecialEvents } from "@/lib/actions/specialEvent.actions";
import Image, { type StaticImageData } from "next/image";
import {
  BookingFormData,
  bookingFormSchema,
  toFieldErrors,
} from "@/lib/validators";
import { PhoneInput } from "@/app/(root)/kitesurfing/booking/phoneInput";
import {
  formatEGP,
  priceFromUnitRates,
  resolveDayUseRate,
  spectatorRate,
  type DayUseRate,
} from "@/lib/pricing";
import {
  type DateKey,
  dateKeyFromUtcMidnight,
  dateKeyInCairo,
  isDateKey,
  isWithinDayUseBookingWindow,
  localCalendarDateFromKey,
  utcMidnightFromKey,
} from "@/lib/date-keys";
import {
  type CalendarEvent,
  DayUseRateCalendar,
  EventDayLink,
  RATE_META,
  SelectedDayEventCard,
  SelectedDayRateCard,
} from "@/components/day-use/DayUseRateCalendar";
import { Checkbox } from "@/components/ui/checkbox";
import { Minus, Plus, CalendarDays, Pencil } from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/utils";

// Instagram is optional in the shared schema (other forms, e.g. Pharaoh
// event booking, don't collect it) but required for day-use bookings.
// Spectator passes don't ask for it, so they use the shared schema as is.
const dayUseBookingFormSchema = bookingFormSchema.extend({
  instagram: z.string().trim().min(1, "Instagram account is required"),
});

/* ─────────────────────────────────────────────────────────────
   One form, two doors. /day-use/booking asks the guest to pick a
   date; a fixed-date variant (an event day) states it instead and
   explains what the day is. Everything past step 1 — pricing,
   validation, the "day-use" service, the emails — is identical,
   because an event registration IS a day-use booking.
   ───────────────────────────────────────────────────────────── */
export type DayUseBookingVariant = {
  /** Set → step 1 states this date instead of opening a picker. */
  fixedDate?: Date;
  /** Bean-bag spectator pass: flat spectator rate, reviewed by staff, paid in
   *  full once approved. Needs `fixedDate`. */
  spectator?: boolean;
  /** Lines shown under a fixed date: what the day actually is. */
  eventHighlights?: string[];
  /** Standing banner (postponement, weather) above step 1. */
  notice?: { title: string; body: string };
  rail: {
    eyebrow: string;
    /** Two-line display headline. Omit when using `lede`. */
    titleTop?: string;
    titleBottom?: string;
    /** A full sentence in place of the display headline. Set at reading size
     *  rather than display size — a sentence at 4rem swamps the rail and
     *  stops being readable. */
    lede?: string;
    bullets: string[];
    /** One-line date/time shown on the mobile banner, where `bullets` are hidden. */
    mobileSummary?: React.ReactNode;
  };
  /** Replaces "When are you coming?" as the step 1 heading. */
  stepOneTitle: string;
  /** Backdrop for the brand rail. Statically imported so Next can size it. */
  photo: StaticImageData;
  /** object-position for that backdrop, as a literal Tailwind class so it
   *  survives the scanner. The rail is a wide, short banner on mobile and a
   *  tall column on desktop, so the crop has to be chosen per photo: point it
   *  at whatever the photo is actually of. */
  photoClassName?: string;
};

/* ─────────────────────────────────────────────────────────────
   Visual world — carried across from /day-use so the button you
   land on matches the button you clicked. Recorded in
   .claude/design-system/pages/day-use.md
   ───────────────────────────────────────────────────────────── */
const NAVY = "#0c1a2e";
const SKY = "#38bdf8";
const MUTED = "#54657a"; // navy-tinted slate, 5.3:1 on white
const HAIRLINE = "#dbe3ec";
const TINT = "#f4f8fb";

const WHATSAPP_HREF = "https://wa.me/201222144388";

const STEP_TITLES = {
  1: "When are you coming?",
  2: "Who's coming?",
  3: "Where do we reach you?",
} as const;

/** A stored-shape (UTC midnight) date's day key. */
const dayKey = dateKeyFromUtcMidnight;

/** A stored-shape date as the local date `format` should print. Formatting
 *  the UTC midnight directly shows the previous day west of UTC. */
function displayDate(date: Date): Date {
  return localCalendarDateFromKey(dayKey(date));
}

const eyebrow =
  "font-[family-name:var(--font-raleway)] text-[0.7rem] tracking-[0.2em] uppercase font-[700]";

/* ── Step 1 for a fixed-date variant: the day is stated, not chosen ──
   No button affordance and no Pencil: nothing here is editable, and
   offering a control that does nothing is worse than offering none. */
function FixedDatePanel({
  date,
  highlights,
}: {
  date: Date;
  highlights?: string[];
}) {
  return (
    <div
      className="rounded-2xl border overflow-hidden"
      style={{ borderColor: HAIRLINE, background: "#fff" }}
    >
      <div className="flex items-center gap-2.5 px-4 py-3.5">
        <CalendarDays
          className="size-4 shrink-0 opacity-60"
          aria-hidden="true"
        />
        <span
          className="text-[0.9375rem] font-[600]"
          style={{ color: NAVY }}
        >
          {format(displayDate(date), "EEEE d MMMM yyyy")}
        </span>
      </div>
      {highlights && highlights.length > 1 && (
        <ul
          className="border-t px-4 py-3.5 space-y-2"
          style={{ borderColor: HAIRLINE, background: TINT }}
        >
          {highlights.map((line) => (
            <li
              key={line}
              className="text-[0.875rem] leading-relaxed flex gap-2.5"
              style={{ color: MUTED }}
            >
              <span
                aria-hidden="true"
                className="mt-1.5 size-1.5 rounded-full shrink-0"
                style={{ background: SKY }}
              />
              {line}
            </li>
          ))}
        </ul>
      )}
      {/* One line isn't a list: no bullet, no marker, just the sentence. */}
      {highlights && highlights.length === 1 && (
        <p
          className="border-t px-4 py-3.5 text-[0.875rem] leading-relaxed"
          style={{ borderColor: HAIRLINE, background: TINT, color: MUTED }}
        >
          {highlights[0]}
        </p>
      )}
    </div>
  );
}

/* ── Standing banner: postponement, weather, anything the guest must
      read before filling in three steps. ── */
function NoticeBanner({ title, body }: { title: string; body: string }) {
  return (
    <div
      className="mb-5 rounded-2xl border px-4 py-3"
      style={{ borderColor: "#fde68a", background: "#fffbeb" }}
    >
      <p className="text-[0.875rem] font-[600]" style={{ color: "#b45309" }}>
        {title}
      </p>
      <p
        className="text-[0.8125rem] mt-1 leading-relaxed"
        style={{ color: "#b45309" }}
      >
        {body}
      </p>
    </div>
  );
}

/* ── Dead end, stated early. A fixed-date form whose date is gone or
      full must say so on arrival rather than let someone fill in three
      steps and meet the server's refusal. ── */
function ClosedNotice({
  rail,
  title,
  body,
}: {
  rail: DayUseBookingVariant["rail"];
  title: string;
  body: string;
}) {
  return (
    <div
      className="min-h-screen flex items-center justify-center px-4 py-16"
      style={{ background: TINT }}
    >
      <div className="w-full max-w-md text-center">
        <span className={cn(eyebrow, "block mb-4")} style={{ color: MUTED }}>
          {rail.eyebrow}
        </span>
        <h1
          className="font-[family-name:var(--font-raleway)] text-[1.75rem] font-[600] tracking-[-0.01em] mb-3"
          style={{ color: NAVY }}
        >
          {title}
        </h1>
        <p
          className="text-[0.9375rem] leading-relaxed mb-7"
          style={{ color: MUTED }}
        >
          {body}
        </p>
        <div className="flex flex-col sm:flex-row gap-3 justify-center">
          <Button
            asChild
            className={cn(eyebrow, "rounded-full min-h-12 px-6")}
            style={{ background: SKY, color: NAVY }}
          >
            <Link href="/day-use/booking">Book another day</Link>
          </Button>
          <Button
            asChild
            variant="outline"
            className={cn(eyebrow, "rounded-full min-h-12 px-6")}
            style={{ borderColor: HAIRLINE, color: NAVY }}
          >
            <a href={WHATSAPP_HREF} target="_blank" rel="noopener noreferrer">
              Message us
            </a>
          </Button>
        </div>
      </div>
    </div>
  );
}

/* ── Live price arithmetic on step 2 ── */
function PriceBreakdown({
  rate,
  adults,
  kids,
  spectator = false,
}: {
  rate: DayUseRate;
  adults: number;
  kids: number;
  spectator?: boolean;
}) {
  const breakdown = priceFromUnitRates(rate, adults, kids);
  const meta = RATE_META[breakdown.rateType];
  return (
    <div
      className="rounded-2xl border p-5"
      style={{ borderColor: HAIRLINE, background: TINT }}
    >
      <div className="flex items-center gap-2.5 mb-4">
        <span
          className="w-1.5 h-1.5 rounded-full shrink-0"
          style={{ background: meta.dot }}
        />
        <span className={eyebrow} style={{ color: meta.color }}>
          {spectator ? "Spectator pass" : `${meta.label} rate`} · {format(localCalendarDateFromKey(rate.dateKey), "d MMM")}
        </span>
      </div>
      <div className="space-y-2.5">
        {adults > 0 && (
          <div className="flex justify-between text-[0.875rem]">
            <span style={{ color: MUTED }}>
              {adults} × adult {formatEGP(breakdown.adultUnitCents)}
            </span>
            <span className="tabular-nums font-[600]" style={{ color: NAVY }}>
              {formatEGP(breakdown.adultTotalCents)}
            </span>
          </div>
        )}
        {kids > 0 && (
          <div className="flex justify-between text-[0.875rem]">
            <span style={{ color: MUTED }}>
              {kids} × child {formatEGP(breakdown.kidsUnitCents)}
            </span>
            <span className="tabular-nums font-[600]" style={{ color: NAVY }}>
              {formatEGP(breakdown.kidsTotalCents)}
            </span>
          </div>
        )}
        {breakdown.groupDiscount && breakdown.groupDiscountCents > 0 && (
          <div className="flex justify-between text-[0.875rem]">
            <span style={{ color: MUTED }}>
              Group discount · {adults} × {formatEGP(breakdown.groupDiscount.perAdultCents)}
            </span>
            <span className="tabular-nums font-[600]" style={{ color: NAVY }}>
              −{formatEGP(breakdown.groupDiscountCents)}
            </span>
          </div>
        )}
      </div>
      {breakdown.groupDiscount &&
        adults === breakdown.groupDiscount.minAdults - 1 && (
          <p
            className="mt-4 rounded-xl border bg-white px-3 py-2.5 text-[0.8125rem] leading-relaxed"
            style={{ borderColor: HAIRLINE, color: NAVY }}
          >
            Add 1 more adult and every adult saves{" "}
            {formatEGP(breakdown.groupDiscount.perAdultCents)}: groups of{" "}
            {breakdown.groupDiscount.minAdults}+ adults get a group discount.
          </p>
        )}
      <div
        className="mt-4 pt-4 border-t flex items-baseline justify-between"
        style={{ borderColor: HAIRLINE }}
      >
        <span className={eyebrow} style={{ color: MUTED }}>
          Total
        </span>
        <span
          className="font-[family-name:var(--font-raleway)] text-[1.75rem] font-[300] tracking-[-0.02em] tabular-nums"
          style={{ color: NAVY }}
        >
          {formatEGP(breakdown.totalCents)}
        </span>
      </div>
    </div>
  );
}

/* ── Guest counter: 44px targets, typeable, clamped ── */
export function CountStepper({
  id,
  label,
  hint,
  value,
  display,
  onDisplayChange,
  onCommit,
  min,
  max,
  disabled,
}: {
  id: string;
  label: string;
  hint?: string;
  value: number;
  display: string;
  onDisplayChange: (next: string) => void;
  onCommit: (next: number) => void;
  min: number;
  max: number;
  disabled?: boolean;
}) {
  const clamp = (n: number) => Math.min(max, Math.max(min, n));
  const step = (delta: number) => {
    const next = clamp((Number.isNaN(value) ? min : value) + delta);
    onDisplayChange(String(next));
    onCommit(next);
  };

  const btn =
    "size-11 shrink-0 rounded-full border flex items-center justify-center transition-colors disabled:opacity-35 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2";

  return (
    <div className="flex items-center justify-between gap-4">
      <div className="min-w-0">
        <label
          htmlFor={id}
          className="block text-[0.9375rem] font-[600]"
          style={{ color: NAVY }}
        >
          {label}
        </label>
        {hint && (
          <p className="text-[0.8125rem] mt-0.5" style={{ color: MUTED }}>
            {hint}
          </p>
        )}
      </div>
      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          className={btn}
          style={{ borderColor: HAIRLINE, color: NAVY }}
          onClick={() => step(-1)}
          disabled={disabled || value <= min}
          aria-label={`One fewer ${label.toLowerCase()}`}
        >
          <Minus className="size-4" strokeWidth={2.5} />
        </button>
        <Input
          id={id}
          type="text"
          inputMode="numeric"
          value={display}
          disabled={disabled}
          onChange={(e) => {
            onDisplayChange(e.target.value);
            const n = parseInt(e.target.value, 10);
            if (!Number.isNaN(n) && n >= min && n <= max) onCommit(n);
          }}
          onBlur={() => {
            const n = parseInt(display, 10);
            const next = Number.isNaN(n) ? min : clamp(n);
            onDisplayChange(String(next));
            onCommit(next);
          }}
          className="w-14 h-11 text-center text-[1rem] font-[700] tabular-nums rounded-full"
          style={{ borderColor: HAIRLINE, color: NAVY }}
        />
        <button
          type="button"
          className={btn}
          style={{ borderColor: HAIRLINE, color: NAVY }}
          onClick={() => step(1)}
          disabled={disabled || value >= max}
          aria-label={`One more ${label.toLowerCase()}`}
        >
          <Plus className="size-4" strokeWidth={2.5} />
        </button>
      </div>
    </div>
  );
}

function DayUseBookingForm({
  variant,
  initialDateKey,
}: {
  variant: DayUseBookingVariant;
  /** A day to pre-select (from a link). Ignored unless it is still bookable. */
  initialDateKey?: string;
}) {
  const { fixedDate, eventHighlights, notice, rail, photo } = variant;
  const spectator = !!variant.spectator && !!fixedDate;
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [step, setStep] = React.useState<1 | 2 | 3>(1);
  // Cairo today, fixed for the life of the page so the calendar, the past
  // check and the rates all agree on it.
  const [todayKey] = React.useState(() => dateKeyInCairo());
  // Past and out-of-window days are known now; a closed day only once the
  // closed dates load, so that check is the effect further down.
  const [prefillKey] = React.useState<DateKey | null>(() =>
    !fixedDate &&
    initialDateKey &&
    isDateKey(initialDateKey) &&
    isWithinDayUseBookingWindow(initialDateKey)
      ? initialDateKey
      : null,
  );
  // Set when the server refused a stale quote: the current rates for that
  // date, shown for review in place of the ones this bundle computes.
  const [serverRate, setServerRate] = React.useState<DayUseRate | null>(null);
  const [policyAccepted, setPolicyAccepted] = React.useState(false);
  const [policyPrompted, setPolicyPrompted] = React.useState(false);
  // Local display strings so users can clear and re-type without the field
  // snapping back mid-keystroke.
  const [adultsInput, setAdultsInput] = React.useState("1");
  const [kidsInput, setKidsInput] = React.useState("0");
  const [closedDates, setClosedDates] = React.useState<Date[]>([]);
  const [closedDatesFailed, setClosedDatesFailed] = React.useState(false);
  const [closedDatesLoading, setClosedDatesLoading] = React.useState(true);
  const [submitError, setSubmitError] = React.useState<string | null>(null);
  const headingRef = React.useRef<HTMLHeadingElement>(null);
  const didMount = React.useRef(false);
  const router = useRouter();

  const loadClosedDates = React.useCallback(() => {
    setClosedDatesLoading(true);
    getPublicClosedDates()
      .then((r) => {
        if (r.success) {
          setClosedDates(r.data.map((cd) => new Date(cd.date)));
          setClosedDatesFailed(false);
        } else {
          setClosedDatesFailed(true);
        }
      })
      .catch(() => setClosedDatesFailed(true))
      .finally(() => setClosedDatesLoading(false));
  }, []);

  React.useEffect(loadClosedDates, [loadClosedDates]);

  const closedKeys = React.useMemo(
    () => new Set(closedDates.map(dayKey)),
    [closedDates],
  );

  // Event days hand the guest to the event's own form. Only the open-date
  // calendar needs them — a fixed-date page already is an event's form. A
  // failed load just leaves the calendar unmarked: the day stays bookable here.
  const [eventsByKey, setEventsByKey] = React.useState<
    ReadonlyMap<DateKey, CalendarEvent>
  >(() => new Map());
  React.useEffect(() => {
    if (fixedDate) return;
    getPublicSpecialEvents()
      .then((r) => {
        if (r.success) setEventsByKey(new Map(r.data.map((e) => [e.dateKey, e])));
      })
      .catch(() => {});
  }, [fixedDate]);

  /** The event a chosen date hands off to, unless the day is full. */
  const eventFor = React.useCallback(
    (date: Date | undefined): CalendarEvent | null => {
      if (!date || fixedDate) return null;
      const key = dayKey(date);
      if (closedKeys.has(key)) return null;
      return eventsByKey.get(key) ?? null;
    },
    [eventsByKey, closedKeys, fixedDate],
  );

  /** The rate the guest is being quoted for a stored-shape date. */
  const rateFor = React.useCallback(
    (date: Date): DayUseRate => {
      const key = dayKey(date);
      // A spectator pass has one price; the server never re-quotes it.
      if (spectator) return spectatorRate(key);
      return serverRate?.dateKey === key ? serverRate : resolveDayUseRate(key);
    },
    [serverRate, spectator],
  );

  // Move focus to the new step heading so the change is announced and keyboard
  // users land in the right place instead of staying on the old button.
  React.useEffect(() => {
    if (!didMount.current) {
      didMount.current = true;
      return;
    }
    headingRef.current?.focus();
  }, [step]);

  const form = useForm({
    defaultValues: {
      name: "",
      // No default: the guest picks a day deliberately (PLAN.md decision 5),
      // unless a link already named one.
      date:
        fixedDate ??
        (prefillKey ? utcMidnightFromKey(prefillKey) : (undefined as unknown as Date)),
      email: "",
      phone: "",
      service: "day-use",
      numberOfPeople: 1,
      numberOfKids: 0,
      totalPriceCents: null,
      time: null,
      instructor: null,
      instagram: "",
    } as BookingFormData,
    validators: {
      onSubmit: ({ value }) => {
        const result = (
          spectator ? bookingFormSchema : dayUseBookingFormSchema
        ).safeParse(value);
        if (result.success) return;
        return toFieldErrors(result.error);
      },
    },
    onSubmitInvalid: () => {
      setSubmitError(
        "Some details still need fixing. Check the highlighted fields below.",
      );
    },
    onSubmit: async ({ value }) => {
      if (!value.date) {
        setSubmitError("Please pick your arrival date.");
        return;
      }
      setSubmitError(null);
      setIsSubmitting(true);
      try {
        const rate = rateFor(value.date);
        const breakdown = priceFromUnitRates(
          rate,
          value.numberOfPeople,
          value.numberOfKids ?? 0,
        );
        const normalizedValue: BookingFormData = {
          ...value,
          service: "day-use",
          instructor: null,
          time: value.time ?? null,
          totalPriceCents: breakdown.totalCents,
          instagram: value.instagram?.trim() || null,
        };
        const result = await createBooking(
          normalizedValue,
          {
            adultUnitCents: rate.adultUnitCents,
            kidsUnitCents: rate.kidsUnitCents,
            groupDiscount: rate.groupDiscount,
          },
          { spectator },
        );
        if (result.success && result.bookingId) {
          toast.success(result.message);
          router.push(`/bookings/${result.bookingId}`);
        } else if ("code" in result && result.code === "PRICE_CHANGED") {
          // Never book at an amount the guest didn't see. Show the new rate,
          // keep everything they typed, and let them send again to accept.
          const next = result.rates;
          const newTotal = priceFromUnitRates(
            next,
            value.numberOfPeople,
            value.numberOfKids ?? 0,
          ).totalCents;
          setServerRate(next);
          const groupTerms = next.groupDiscount
            ? `, with ${formatEGP(next.groupDiscount.perAdultCents)} off each adult for groups of ${next.groupDiscount.minAdults}+ adults`
            : ", with no group discount";
          setSubmitError(
            `The price for ${format(localCalendarDateFromKey(next.dateKey), "EEEE d MMMM")} has changed since you picked it: ` +
              `now ${formatEGP(next.adultUnitCents)} per adult and ${formatEGP(next.kidsUnitCents)} per child${groupTerms}. ` +
              `Your new total is ${formatEGP(newTotal)} (was ${formatEGP(breakdown.totalCents)}). Nothing has been booked — check the total below and press Request my day to continue at the new price.`,
          );
          setIsSubmitting(false);
        } else {
          const message = result.message || "We couldn't create that booking.";
          setSubmitError(message);
          toast.error(message);
          setIsSubmitting(false);
        }
      } catch (error: any) {
        const message =
          error?.message || "Something went wrong. Please try again.";
        setSubmitError(message);
        toast.error(message);
        setIsSubmitting(false);
      }
    },
  });

  // A pre-selected day that turns out to be full falls back to the normal,
  // empty picker rather than leaving a closed day selected.
  React.useEffect(() => {
    if (!prefillKey || !closedKeys.has(prefillKey)) return;
    const current = form.getFieldValue("date");
    if (current && dayKey(current) === prefillKey) {
      form.setFieldValue("date", undefined as unknown as Date);
    }
  }, [prefillKey, closedKeys, form]);

  // A fixed-date form has exactly two dead ends, and both have to be met on
  // arrival: the server refuses a closed date (createBooking) and would
  // otherwise happily accept a booking for a day that has already been and
  // gone. Neither should be discovered three steps in.
  const fixedDateIsPast =
    !!fixedDate && dayKey(fixedDate) < todayKey;
  const fixedDateIsClosed = !!fixedDate && closedKeys.has(dayKey(fixedDate));

  const goToStep = (next: 1 | 2 | 3) => {
    setSubmitError(null);
    setStep(next);
  };

  const handleNext = () => {
    if (step === 1) {
      const selected = form.getFieldValue("date");
      if (!selected) {
        // Continue reads as unavailable until a day is picked, but still
        // says why when pressed rather than being a silent dead button.
        setSubmitError("Pick a day on the calendar to continue.");
        return;
      }
      if (closedKeys.has(dayKey(selected))) {
        setSubmitError("We're fully booked that day. Please pick another date.");
        return;
      }
      goToStep(2);
      return;
    }
    if (step === 2) {
      if (!policyAccepted) {
        // Never a silent dead button: say what's blocking and offer a way out.
        setPolicyPrompted(true);
        return;
      }
      goToStep(3);
    }
  };

  const focusRing = {
    "--tw-ring-color": SKY,
  } as React.CSSProperties;

  if (fixedDateIsPast) {
    return (
      <ClosedNotice
        rail={rail}
        title="This day has passed"
        body="Registration for this day is closed. The beach is open every other day — pick one and we'll see you there."
      />
    );
  }

  if (fixedDateIsClosed) {
    return (
      <ClosedNotice
        rail={rail}
        title="This day is fully booked"
        body="We've reached capacity for this date. Message us and we'll let you know if anything opens up."
      />
    );
  }

  return (
    <div className="min-h-screen md:flex" style={{ background: TINT }}>
      {/* ── Brand rail: a banner on mobile, a pinned column on desktop.
             Sticky so the headline and the beach stay in view however long the
             form column gets — otherwise both sit below the fold. ── */}
      <div
        className={cn(
          "relative md:w-1/2 lg:w-[55%] sm:h-64 md:h-[calc(100vh-96px)] lg:h-[calc(100vh-110px)] md:self-start md:sticky md:top-[96px] lg:top-[110px] overflow-hidden",
          rail.mobileSummary ? "h-60" : "h-52",
        )}
      >
        <Image
          src={photo}
          alt=""
          aria-hidden="true"
          fill
          priority
          sizes="(max-width: 768px) 100vw, 55vw"
          className={cn(
            "object-cover",
            variant.photoClassName ?? "object-[center_72%]",
          )}
        />
        <div
          className="absolute inset-0"
          style={{
            background: `linear-gradient(to top, ${NAVY}f2 0%, ${NAVY}99 45%, ${NAVY}40 100%)`,
          }}
        />
        {/* Bottom-anchored on the mobile banner; centred on desktop, where the
            fixed site header eats the top of a 100vh column. */}
        <div className="relative h-full flex flex-col justify-end md:justify-center p-6 sm:p-8 md:p-12 lg:p-16">
          <span
            className={cn(eyebrow, "mb-3 sm:mb-4")}
            style={{ color: SKY }}
          >
            {rail.eyebrow}
          </span>
          {rail.lede ? (
            <p className="font-[family-name:var(--font-raleway)] text-white font-[300] text-[clamp(1.125rem,2.2vw,1.5rem)] leading-[1.35] tracking-[-0.01em] max-w-[22ch] mb-4 sm:mb-6">
              {rail.lede}
            </p>
          ) : (
            <p className="font-[family-name:var(--font-raleway)] text-white leading-[0.95] mb-4 sm:mb-6">
              <span className="block text-[clamp(2rem,6vw,4rem)] font-[100] tracking-[-0.02em]">
                {rail.titleTop}
              </span>
              <span className="block text-[clamp(2rem,6vw,4rem)] font-[800] tracking-[-0.02em]">
                {rail.titleBottom}
              </span>
            </p>
          )}
          {rail.mobileSummary && (
            <p className="sm:hidden text-white/85 text-[0.8125rem] font-[400]">
              {rail.mobileSummary}
            </p>
          )}
          <div className="hidden sm:flex flex-wrap gap-x-5 gap-y-2">
            {rail.bullets.map((item) => (
              <span
                key={item}
                className="text-white/75 text-[0.8125rem] font-[300]"
              >
                {item}
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* ── Form column ── */}
      <div className="md:w-1/2 lg:w-[45%] flex flex-col justify-center px-4 sm:px-8 lg:px-14 py-8 md:py-12 pb-28 md:pb-12">
        <div className="w-full max-w-md mx-auto">
          {/* Progress */}
          <div className="mb-7">
            <div className="flex items-center justify-between mb-3">
              <span className={eyebrow} style={{ color: MUTED }}>
                Step {step} of 3
              </span>
              {step > 1 && (
                <button
                  type="button"
                  onClick={() => goToStep((step - 1) as 1 | 2 | 3)}
                  disabled={isSubmitting}
                  className="text-[0.8125rem] underline underline-offset-4 rounded focus-visible:outline-none focus-visible:ring-2 disabled:opacity-40"
                  style={{ color: MUTED, ...focusRing }}
                >
                  Back
                </button>
              )}
            </div>
            <div
              className="flex gap-1.5"
              role="progressbar"
              aria-valuenow={step}
              aria-valuemin={1}
              aria-valuemax={3}
              aria-label={`Booking progress: step ${step} of 3`}
            >
              {([1, 2, 3] as const).map((s) => (
                <span
                  key={s}
                  className="h-1 flex-1 rounded-full transition-colors duration-300"
                  style={{ background: s <= step ? SKY : HAIRLINE }}
                />
              ))}
            </div>
          </div>

          <h1
            ref={headingRef}
            tabIndex={-1}
            className="font-[family-name:var(--font-raleway)] text-[1.5rem] font-[600] tracking-[-0.01em] mb-6 outline-none"
            style={{ color: NAVY }}
          >
            {step === 1 ? variant.stepOneTitle : STEP_TITLES[step]}
          </h1>

          {/* Anything that changed the page state gets announced here. */}
          <div aria-live="polite" className="sr-only">
            {`Step ${step} of 3. ${
              step === 1 ? variant.stepOneTitle : STEP_TITLES[step]
            }`}
          </div>

          {notice && (
            <NoticeBanner title={notice.title} body={notice.body} />
          )}

          {submitError && (
            <div
              role="alert"
              className="mb-5 rounded-2xl border px-4 py-3 text-[0.875rem]"
              style={{
                borderColor: "#fecaca",
                background: "#fef2f2",
                color: "#b91c1c",
              }}
            >
              {submitError}
            </div>
          )}

          <form
            id="day-use-booking-form"
            onSubmit={(e) => {
              e.preventDefault();
              form.handleSubmit();
            }}
          >
            {/* ── STEP 1: Date ── */}
            {step === 1 && (
              <FieldGroup>
                <form.Field
                  name="date"
                  children={(field) => {
                    const isInvalid =
                      field.state.meta.isTouched && !field.state.meta.isValid;
                    return (
                      <Field data-invalid={isInvalid}>
                        <FieldLabel
                          className="text-[0.9375rem] font-[600]"
                          style={{ color: NAVY }}
                        >
                          {fixedDate ? "Your day" : "Arrival date"}
                        </FieldLabel>
                        {fixedDate ? (
                          <FixedDatePanel
                            date={fixedDate}
                            highlights={eventHighlights}
                          />
                        ) : (
                          <DayUseRateCalendar
                            selectedKey={
                              field.state.value ? dayKey(field.state.value) : null
                            }
                            onSelect={(key: DateKey) => {
                              field.handleChange(utcMidnightFromKey(key));
                              setSubmitError(null);
                            }}
                            closedKeys={closedKeys}
                            closedDatesLoading={closedDatesLoading}
                            closedDatesFailed={closedDatesFailed}
                            onRetryClosedDates={loadClosedDates}
                            todayKey={todayKey}
                            eventsByKey={eventsByKey}
                          />
                        )}

                        {(() => {
                          const event = eventFor(field.state.value);
                          return event && <SelectedDayEventCard event={event} />;
                        })()}
                        {field.state.value && !spectator && (
                          <SelectedDayRateCard rate={rateFor(field.state.value)} />
                        )}
                        {isInvalid && (
                          <FieldError errors={field.state.meta.errors} />
                        )}
                      </Field>
                    );
                  }}
                />
              </FieldGroup>
            )}

            {/* ── STEP 2: Party size + price ── */}
            {step === 2 && (
              <form.Subscribe
                selector={(state) => ({
                  date: state.values.date,
                  adults: state.values.numberOfPeople,
                  kids: state.values.numberOfKids,
                })}
                children={({ date, adults, kids }) => (
                  <div className="space-y-6">
                    <div className="space-y-5">
                      <form.Field
                        name="numberOfPeople"
                        children={(field) => (
                          <CountStepper
                            id={field.name}
                            label="Adults"
                            hint="9 years and over"
                            value={field.state.value}
                            display={adultsInput}
                            onDisplayChange={setAdultsInput}
                            onCommit={field.handleChange}
                            min={1}
                            max={100}
                            disabled={isSubmitting}
                          />
                        )}
                      />
                      <div
                        className="border-t"
                        style={{ borderColor: HAIRLINE }}
                      />
                      <form.Field
                        name="numberOfKids"
                        children={(field) => (
                          <CountStepper
                            id={field.name}
                            label="Children"
                            hint="5–8 years · under 5 free"
                            value={field.state.value ?? 0}
                            display={kidsInput}
                            onDisplayChange={setKidsInput}
                            onCommit={field.handleChange}
                            min={0}
                            max={100}
                            disabled={isSubmitting}
                          />
                        )}
                      />
                    </div>

                    {date && (adults > 0 || (kids ?? 0) > 0) && (
                      <PriceBreakdown
                        rate={rateFor(date)}
                        adults={adults}
                        kids={kids ?? 0}
                        spectator={spectator}
                      />
                    )}

                    {/* House policy — stated, not silently enforced */}
                    <div
                      className="rounded-2xl border p-4"
                      style={{
                        borderColor: policyPrompted && !policyAccepted
                          ? "#fecaca"
                          : HAIRLINE,
                        background:
                          policyPrompted && !policyAccepted
                            ? "#fef2f2"
                            : "#ffffff",
                      }}
                    >
                      <div className="flex items-start gap-3">
                        <Checkbox
                          id="group-policy"
                          checked={policyAccepted}
                          onCheckedChange={(v) => {
                            setPolicyAccepted(!!v);
                            if (v) setPolicyPrompted(false);
                          }}
                          className="mt-0.5 size-5"
                        />
                        <div className="min-w-0">
                          <label
                            htmlFor="group-policy"
                            className="text-[0.875rem] leading-snug cursor-pointer select-none block"
                            style={{ color: NAVY }}
                          >
                            I confirm we&apos;re a mixed group or a family.
                          </label>
                          <p
                            className="text-[0.8125rem] mt-1.5 leading-relaxed"
                            style={{ color: MUTED }}
                          >
                            Fins admits mixed groups and families only. Groups
                            that don&apos;t meet this may be turned away at the
                            gate.
                          </p>
                          {policyPrompted && !policyAccepted && (
                            <p
                              role="alert"
                              className="text-[0.8125rem] mt-2.5 leading-relaxed"
                              style={{ color: "#b91c1c" }}
                            >
                              We need this confirmed before you continue. If
                              your group doesn&apos;t fit,{" "}
                              <a
                                href={WHATSAPP_HREF}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="underline underline-offset-4 font-[600]"
                              >
                                message us on WhatsApp
                              </a>{" "}
                              and we&apos;ll see what we can do.
                            </p>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              />
            )}

            {/* ── STEP 3: Contact details + summary ── */}
            {step === 3 && (
              <form.Subscribe
                selector={(state) => ({
                  date: state.values.date,
                  adults: state.values.numberOfPeople,
                  kids: state.values.numberOfKids,
                })}
                children={({ date, adults, kids }) => (
                  <div className="space-y-6">
                    {date && (
                      <div
                        className="rounded-2xl border p-5"
                        style={{ borderColor: HAIRLINE, background: TINT }}
                      >
                        <div className="flex items-start justify-between gap-3 mb-4">
                          <div className="min-w-0">
                            <p
                              className="text-[0.9375rem] font-[600]"
                              style={{ color: NAVY }}
                            >
                              {format(displayDate(date), "EEEE d MMMM")}
                            </p>
                            <p
                              className="text-[0.8125rem] mt-0.5"
                              style={{ color: MUTED }}
                            >
                              {adults} {adults === 1 ? "adult" : "adults"}
                              {(kids ?? 0) > 0 &&
                                ` · ${kids} ${kids === 1 ? "child" : "children"}`}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => goToStep(fixedDate ? 2 : 1)}
                            className="shrink-0 inline-flex items-center gap-1.5 text-[0.8125rem] rounded-full px-3 py-2 border focus-visible:outline-none focus-visible:ring-2"
                            style={{
                              color: NAVY,
                              borderColor: HAIRLINE,
                              background: "#fff",
                              ...focusRing,
                            }}
                          >
                            <Pencil className="size-3" aria-hidden="true" />
                            Edit
                          </button>
                        </div>
                        <div
                          className="pt-4 border-t flex items-baseline justify-between"
                          style={{ borderColor: HAIRLINE }}
                        >
                          <span className={eyebrow} style={{ color: MUTED }}>
                            Total
                            {priceFromUnitRates(rateFor(date), adults, kids ?? 0)
                              .groupDiscountCents > 0 && (
                              <span
                                className="block mt-1 normal-case tracking-normal font-[400]"
                                style={{ color: MUTED }}
                              >
                                incl. group discount
                              </span>
                            )}
                          </span>
                          <span
                            className="font-[family-name:var(--font-raleway)] text-[2.5rem] font-[200] tracking-[-0.02em] tabular-nums leading-none"
                            style={{ color: NAVY }}
                          >
                            {formatEGP(
                              priceFromUnitRates(rateFor(date), adults, kids ?? 0)
                                .totalCents,
                            )}
                          </span>
                        </div>
                      </div>
                    )}

                    <FieldGroup>
                      <form.Field
                        name="name"
                        children={(field) => {
                          const isInvalid =
                            field.state.meta.isTouched &&
                            !field.state.meta.isValid;
                          return (
                            <Field data-invalid={isInvalid}>
                              <FieldLabel
                                htmlFor={field.name}
                                className="text-[0.9375rem] font-[600]"
                                style={{ color: NAVY }}
                              >
                                Full name
                              </FieldLabel>
                              <Input
                                id={field.name}
                                type="text"
                                value={field.state.value}
                                onBlur={field.handleBlur}
                                onChange={(e) =>
                                  field.handleChange(e.target.value)
                                }
                                aria-invalid={isInvalid}
                                placeholder="First and family name"
                                autoComplete="name"
                                disabled={isSubmitting}
                                className="rounded-full min-h-11 text-[0.9375rem]"
                                style={{ borderColor: HAIRLINE }}
                              />
                              {isInvalid && (
                                <FieldError errors={field.state.meta.errors} />
                              )}
                            </Field>
                          );
                        }}
                      />
                      <form.Field
                        name="email"
                        children={(field) => {
                          const isInvalid =
                            field.state.meta.isTouched &&
                            !field.state.meta.isValid;
                          return (
                            <Field data-invalid={isInvalid}>
                              <FieldLabel
                                htmlFor={field.name}
                                className="text-[0.9375rem] font-[600]"
                                style={{ color: NAVY }}
                              >
                                Email
                              </FieldLabel>
                              <Input
                                id={field.name}
                                type="email"
                                inputMode="email"
                                value={field.state.value}
                                onBlur={field.handleBlur}
                                onChange={(e) =>
                                  field.handleChange(e.target.value)
                                }
                                aria-invalid={isInvalid}
                                placeholder="you@example.com"
                                autoComplete="email"
                                disabled={isSubmitting}
                                className="rounded-full min-h-11 text-[0.9375rem]"
                                style={{ borderColor: HAIRLINE }}
                              />
                              {isInvalid && (
                                <FieldError errors={field.state.meta.errors} />
                              )}
                            </Field>
                          );
                        }}
                      />
                      <form.Field
                        name="phone"
                        children={(field) => {
                          const isInvalid =
                            field.state.meta.isTouched &&
                            !field.state.meta.isValid;
                          return (
                            <Field data-invalid={isInvalid}>
                              <FieldLabel
                                htmlFor={field.name}
                                className="text-[0.9375rem] font-[600]"
                                style={{ color: NAVY }}
                              >
                                Phone
                              </FieldLabel>
                              <PhoneInput
                                id={field.name}
                                type="text"
                                value={field.state.value}
                                onBlur={field.handleBlur}
                                onChange={field.handleChange}
                                aria-invalid={isInvalid}
                                defaultCountry="EG"
                                autoComplete="tel"
                                disabled={isSubmitting}
                              />
                              {isInvalid && (
                                <FieldError errors={field.state.meta.errors} />
                              )}
                            </Field>
                          );
                        }}
                      />
                      {!spectator && (
                      <form.Field
                        name="instagram"
                        children={(field) => {
                          const isInvalid =
                            field.state.meta.isTouched &&
                            !field.state.meta.isValid;
                          return (
                            <Field data-invalid={isInvalid}>
                              <FieldLabel
                                htmlFor={field.name}
                                className="text-[0.9375rem] font-[600]"
                                style={{ color: NAVY }}
                              >
                                Instagram
                              </FieldLabel>
                              <Input
                                id={field.name}
                                type="text"
                                value={field.state.value ?? ""}
                                onBlur={field.handleBlur}
                                onChange={(e) =>
                                  field.handleChange(e.target.value)
                                }
                                aria-invalid={isInvalid}
                                aria-describedby="instagram-help"
                                placeholder="@yourhandle"
                                autoComplete="off"
                                disabled={isSubmitting}
                                className="rounded-full min-h-11 text-[0.9375rem]"
                                style={{ borderColor: HAIRLINE }}
                              />
                              <p
                                id="instagram-help"
                                className="text-[0.8125rem] leading-relaxed"
                                style={{ color: MUTED }}
                              >
                                We check social accounts as part of confirming a
                                booking — it&apos;s how we keep the club feeling
                                the way it does. A private account is fine.
                              </p>
                              {isInvalid && (
                                <FieldError errors={field.state.meta.errors} />
                              )}
                            </Field>
                          );
                        }}
                      />
                      )}
                    </FieldGroup>

                    {/* What actually happens after Reserve */}
                    <div
                      className="rounded-2xl border p-4 space-y-1.5"
                      style={{ borderColor: HAIRLINE, background: "#fff" }}
                    >
                      {[
                        // Two server paths exist: returning guests go straight
                        // to payment, new ones wait on an availability review.
                        // This wording stays true for both.
                        "No payment now — nothing is charged on this screen.",
                        "We'll confirm your day on WhatsApp, usually within 24 hours.",
                        "You'll then get a payment link that stays valid for 24 hours.",
                      ].map((line) => (
                        <p
                          key={line}
                          className="text-[0.8125rem] leading-relaxed flex gap-2"
                          style={{ color: MUTED }}
                        >
                          <span
                            aria-hidden="true"
                            className="mt-1.5 size-1 rounded-full shrink-0"
                            style={{ background: SKY }}
                          />
                          {line}
                        </p>
                      ))}
                    </div>
                  </div>
                )}
              />
            )}
          </form>

          {/* ── Footer action ── */}
          <div className="mt-7">
            {step < 3 ? (
              <form.Subscribe selector={(state) => state.values.date}>
                {(date) => {
                  // An event day is booked on the event's own form, so its
                  // link replaces Continue rather than sitting beside it.
                  const event = step === 1 ? eventFor(date) : null;
                  if (event) return <EventDayLink event={event} />;
                  const noDate = !date;
                  // Reads as unavailable until a day is picked, but stays
                  // pressable so it can say why (handleNext).
                  const waiting = step === 1 && noDate;
                  return (
                    <Button
                      type="button"
                      onClick={handleNext}
                      disabled={isSubmitting}
                      aria-disabled={waiting || undefined}
                      className={cn(
                        eyebrow,
                        "w-full rounded-full min-h-12 hover:opacity-90 transition-opacity",
                        waiting && "opacity-50 hover:opacity-50",
                      )}
                      style={{ background: SKY, color: NAVY }}
                    >
                      Continue
                    </Button>
                  );
                }}
              </form.Subscribe>
            ) : (
              <Button
                type="submit"
                form="day-use-booking-form"
                disabled={isSubmitting}
                className={cn(
                  eyebrow,
                  "w-full rounded-full min-h-12 hover:opacity-90 transition-opacity",
                )}
                style={{ background: SKY, color: NAVY }}
              >
                {isSubmitting ? "Sending…" : spectator ? "Request my spectator pass" : "Request my day"}
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default DayUseBookingForm;
