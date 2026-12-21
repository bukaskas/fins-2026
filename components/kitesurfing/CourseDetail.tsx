import Image, { StaticImageData } from "next/image";
import Link from "next/link";
import { Clock, Flag, Wind } from "lucide-react";
import BookCourseLink from "@/components/kitesurfing/BookCourseLink";
import type { CourseSlug } from "@/lib/booking-url";

/**
 * Shared building blocks for the course detail pages
 * (beginner / intro / refresher), styled to match the
 * kitesurfing page — see .claude/design-system/MASTER.md.
 */

/*
 * The course hero mirrors the /kitesurfing hero: one sentence-case title at one
 * weight, a line of description, and the photo without a raised frame. It is
 * not wrapped in Reveal — it is on screen at load, so it is simply there.
 */
export function CourseHero({
  title,
  description,
  image,
  imageAlt,
  course,
  bookLabel,
}: {
  title: string;
  description: string;
  image: StaticImageData;
  imageAlt: string;
  /** Sent to the school app so the guest arrives with this course chosen. */
  course: CourseSlug;
  bookLabel: string;
}) {
  return (
    <section className="bg-neu-base overflow-hidden">
      <div className="max-w-7xl mx-auto px-6 md:px-14 lg:px-20 pt-10 md:pt-16 pb-10 md:pb-14 grid lg:grid-cols-[1fr_1.1fr] gap-8 lg:gap-14 items-center">
        <div>
          <h1 className="font-[family-name:var(--font-raleway)] text-[clamp(2.5rem,5vw,4.25rem)] font-[700] leading-[1.02] tracking-[-0.02em] text-neu-fg">
            {title}
          </h1>
          <p className="mt-6 max-w-[34em] font-[family-name:var(--font-raleway)] text-[1.0625rem] font-[400] leading-[1.6] text-neu-fg">
            {description}
          </p>
          {/* The CourseAside's Book button is below the first screen at every
              width (about 1,200px down on desktop, 3,200px on a phone, where
              the aside stacks under all the content), so the hero carries the
              action too. The two are never on screen together. */}
          <BookCourseLink
            course={course}
            className="neu-btn mt-8 inline-flex min-h-[48px] items-center gap-2 rounded-2xl bg-neu-primary px-6 text-[0.9375rem] font-[600] text-neu-fg shadow-neu-sm"
          >
            {bookLabel}
          </BookCourseLink>
        </div>

        <div className="relative aspect-[4/3] overflow-hidden rounded-[1.75rem]">
          <Image
            src={image}
            alt={imageAlt}
            fill
            priority
            placeholder="blur"
            className="object-cover"
            sizes="(max-width: 1024px) 100vw, 55vw"
          />
        </div>
      </div>
    </section>
  );
}

export function CourseIntro({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <div className="space-y-4">
      <h2 className="max-w-3xl text-3xl md:text-4xl font-[700] leading-tight tracking-[-0.02em] text-neu-fg">
        {title}
      </h2>
      <p className="max-w-3xl text-base md:text-lg leading-8 text-neu-muted font-[400]">
        {description}
      </p>
    </div>
  );
}

export function InfoCard({ title, items }: { title: string; items: string[] }) {
  return (
    <section className="neu-raised-sm rounded-3xl p-6 md:p-7">
      <h2 className="text-xl md:text-2xl font-[600] text-neu-fg">{title}</h2>
      <ul className="mt-5 space-y-3 text-neu-muted">
        {items.map((item) => (
          <li key={item} className="flex items-start gap-3 leading-7">
            <span
              aria-hidden="true"
              className="mt-2.5 h-2 w-2 shrink-0 rounded-full bg-neu-primary"
            />
            <span className="text-[0.95rem] font-[400]">{item}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

export type CourseFlowStep = {
  title: string;
  description: string;
  /** Time for this step as a guest reads it ("2 h private · 2 h 40 min group"). */
  duration?: string;
};

export type CourseFlowMilestone = {
  title: string;
  description: React.ReactNode;
};

type FlowMilestoneStop = CourseFlowMilestone & { duration?: never };

type FlowStop =
  | ({ kind: "step"; number: number } & CourseFlowStep)
  | ({ kind: "before" } & FlowMilestoneStop)
  | ({ kind: "after" } & FlowMilestoneStop);

/*
 * The course as a vertical timeline: an optional "before" stop, the numbered
 * steps, an optional "after" stop. Vertical at every width — beside the sticky
 * aside the reading column is ~650px, too narrow for five stops in a row.
 *
 * The rail is a groove pressed into the base. With `inWater`, the stretch from
 * the first step onward is filled in the primary: everything before it is on
 * land, everything after it is on the water, ending at the filled "after" disc.
 * The fill draws itself on scroll where scroll-driven animation is supported
 * (.course-water in globals.css) and is simply drawn everywhere else.
 */
export function CourseFlow({
  title,
  steps,
  stepLabel = "Step",
  note,
  before,
  after,
  inWater = false,
}: {
  title: string;
  steps: CourseFlowStep[];
  /** Read before each step's title by screen readers ("Session 1: …"). */
  stepLabel?: string;
  note?: string;
  before?: CourseFlowMilestone;
  after?: CourseFlowMilestone;
  inWater?: boolean;
}) {
  const stops: FlowStop[] = [
    ...(before ? [{ kind: "before" as const, ...before }] : []),
    ...steps.map((s, i) => ({ kind: "step" as const, number: i + 1, ...s })),
    ...(after ? [{ kind: "after" as const, ...after }] : []),
  ];

  return (
    <section aria-labelledby="course-flow-title">
      <h2
        id="course-flow-title"
        className="text-xl md:text-2xl font-[600] text-neu-fg"
      >
        {title}
      </h2>
      {note && (
        <p className="mt-2 max-w-[40em] text-[0.95rem] leading-7 text-neu-muted font-[400]">
          {note}
        </p>
      )}

      <ol className="mt-8">
        {stops.map((stop, i) => {
          const isLast = i === stops.length - 1;
          const water = inWater && stop.kind === "step";
          return (
            <li
              key={`${stop.kind}-${stop.title}`}
              className={`relative grid grid-cols-[2.75rem_minmax(0,1fr)] gap-x-4 md:gap-x-5 ${
                isLast ? "" : "pb-9 md:pb-10"
              }`}
            >
              {/* Connector from this stop's disc to the next one's; both ends
                  sit under the discs, so the seams never show. */}
              {!isLast && (
                <span
                  aria-hidden="true"
                  className="absolute left-4 top-[1.375rem] -bottom-[1.375rem] w-3 rounded-full bg-neu-inset shadow-neu-inset-sm"
                >
                  {water && (
                    <span className="course-water absolute inset-x-[3px] inset-y-0 rounded-full bg-neu-primary" />
                  )}
                </span>
              )}

              <FlowMarker stop={stop} />

              <div className="pt-2">
                <h3 className="text-lg font-[600] leading-7 text-neu-fg [text-wrap:balance]">
                  {stop.kind === "step" && (
                    <span className="sr-only">
                      {stepLabel} {stop.number}:{" "}
                    </span>
                  )}
                  {stop.title}
                </h3>
                {stop.duration && (
                  <p className="mt-2 flex w-fit items-center gap-1.5 rounded-full bg-neu-inset/45 px-3 py-1 text-[0.8125rem] font-[600] leading-5 text-neu-fg">
                    <Clock aria-hidden="true" className="size-3.5 shrink-0" />
                    {stop.duration}
                  </p>
                )}
                <p
                  className={`mt-2 text-[0.95rem] leading-7 font-[400] ${
                    stop.kind === "after" ? "text-neu-fg" : "text-neu-muted"
                  }`}
                >
                  {stop.description}
                </p>
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/* Land is pressed into the surface, each step is raised out of it, and the
   finish is the one filled disc — the payoff the course is bought for. */
function FlowMarker({ stop }: { stop: FlowStop }) {
  const disc =
    "relative z-10 flex size-11 shrink-0 items-center justify-center rounded-full";

  if (stop.kind === "before") {
    return (
      <span
        aria-hidden="true"
        className={`${disc} bg-neu-inset text-neu-muted shadow-neu-inset-sm`}
      >
        <Wind className="size-5" strokeWidth={2} />
      </span>
    );
  }

  if (stop.kind === "after") {
    return (
      <span
        aria-hidden="true"
        className={`${disc} bg-neu-primary text-neu-fg shadow-neu-sm`}
      >
        <Flag className="size-5" strokeWidth={2} />
      </span>
    );
  }

  return (
    <span
      aria-hidden="true"
      className={`${disc} bg-neu-base text-[1.0625rem] font-[700] tabular-nums text-neu-primary-ink shadow-neu-sm`}
    >
      {stop.number}
    </span>
  );
}

/** An inline link inside timeline copy. */
export function FlowLink({
  href,
  children,
}: {
  href: string;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      className="font-[600] text-neu-primary-ink underline decoration-neu-primary-ink/40 decoration-[1.5px] underline-offset-[5px] transition-[text-decoration-color] duration-150 hover:decoration-neu-primary-ink"
    >
      {children}
    </Link>
  );
}

export function CourseAside({
  title,
  rows,
  note,
  bookLabel,
  course,
}: {
  title: string;
  rows: { label: string; value: string }[];
  note: string;
  bookLabel: string;
  /** Sent to the school app so the guest arrives with this course chosen. */
  course: CourseSlug;
}) {
  return (
    <aside className="h-fit neu-raised rounded-3xl p-6 md:sticky md:top-32 md:p-8">
      <h2 className="text-xl md:text-2xl font-[600] text-neu-fg">{title}</h2>
      <div className="mt-6 space-y-5">
        {rows.map(({ label, value }) => (
          <div
            key={label}
            className="flex items-center justify-between gap-4 border-b border-[#8898aa]/20 pb-3 text-sm"
          >
            <span className="text-neu-muted font-[400]">{label}</span>
            <span className="text-right font-[600] text-neu-fg">{value}</span>
          </div>
        ))}
      </div>

      <p className="mt-6 text-sm leading-7 text-neu-muted font-[400]">{note}</p>

      <div className="mt-8 flex flex-col gap-3">
        <BookCourseLink
          course={course}
          className="neu-btn inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl bg-neu-primary px-6 text-[0.9375rem] font-[600] text-neu-fg shadow-neu-sm"
        >
          {bookLabel}
        </BookCourseLink>
        <Link
          href="/kitesurfing"
          className="neu-btn neu-raised-sm inline-flex min-h-[48px] items-center justify-center rounded-2xl px-6 text-[0.9375rem] font-[600] text-neu-fg"
        >
          Back to kitesurfing
        </Link>
      </div>
    </aside>
  );
}

export function CourseLayout({
  children,
  aside,
}: {
  children: React.ReactNode;
  aside: React.ReactNode;
}) {
  return (
    /* Measure is set by the grid ratio, not a max-width: at max-w-7xl the
       reading column resolves to 653px, which is ~59ch against the 18px body.
       A `max-w-[68ch]` guard was tried here and removed — `ch` resolves against
       this element's inherited 16px, so it computed to the same 653px and never
       bound. */
    <section className="mx-auto grid max-w-7xl gap-8 px-6 py-12 md:grid-cols-[1.35fr_0.85fr] md:px-14 lg:gap-14 lg:px-20">
      <div className="space-y-8">{children}</div>
      {aside}
    </section>
  );
}
