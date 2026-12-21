# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Design system

UI work must follow `.claude/design-system/MASTER.md` (Neumorphism / Soft UI tokens and rules). Before building or restyling a page, check `.claude/design-system/pages/[page-name].md` — if it exists, its rules override MASTER.md.

## Commands

```bash
npm run dev          # start dev server (Next.js)
npm run build        # production build
npm run lint         # ESLint
npm run email        # react-email dev server (./emails/)

npx prisma migrate dev --name <name>   # create + apply a migration
npx prisma migrate deploy              # apply pending migrations (CI/prod)
npx prisma studio                      # GUI database browser
npx prisma generate                    # regenerate Prisma Client after schema change

npm test             # Vitest in watch mode; `npm test -- --run` for a single run
```

`npm run build` runs `prisma migrate deploy` before `next build`, so it applies pending migrations to whatever `DATABASE_URL` points at.

**Tests** are Vitest (`vitest.config.mts`), node environment, picking up `lib/**/*.test.ts` only. They cover pure logic: pricing (`lib/pricing.test.ts`) and the booking lifecycle, payment window and follow-up rules (`lib/bookings/`). There are no component or end-to-end tests.

## Architecture

**Next.js App Router** with React Server Components. All routes live under `app/`. The main user-facing section is `app/(root)/` with its own layout. API routes exist only where something outside the app calls in:

- `app/api/auth/[...nextauth]` — NextAuth
- `app/api/payments/flash/webhook` — Flash payment gateway webhook (HMAC-verified)
- `app/api/cron/cancel-expired-bookings` — Vercel cron (schedule in `vercel.json`, hourly 05:00–21:00 UTC so Neon can scale to zero overnight)
- `app/api/expenses/invoice`, `app/api/instructors/[id]/invoice` — PDF invoice downloads

**Server Actions** (`lib/actions/*.actions.ts`) are the data layer — all database reads and writes go through these async functions decorated with `"use server"`. Client components call them directly; no REST/tRPC layer exists.

**Database** is Neon serverless PostgreSQL via Prisma ORM. Client singleton is at `db/prisma.ts` using the Neon adapter. The schema covers: bookings, lessons/sessions, beach use, rentals/inventory, orders/payments, wallet/ledger, and auth.

**Money is always stored in integer cents** (`*Cents` suffix on fields). The `WalletLedger` table is append-only — never delete or update rows, only insert.

**Auth** is NextAuth v4 with a credentials provider (bcryptjs) and Prisma adapter. Session strategy is JWT (30-day max age). Role enum: `ADMIN | MEMBER | STAFF | ACCOUNTANT | INSTRUCTOR | KITER | OWNER | DAYPASS | RECEPTION`.

**Authorization is capability-based.** `lib/permissions.ts` maps capabilities (`bookings:manage`, `desk:checkin`, `desk:collect`, …) to roles; guard with `requireCapability(...)` from `lib/auth-guard.ts`, never a hardcoded role list. Every server action that reads or writes sensitive data must check the session itself — server actions are public POST endpoints, so the route gate in `proxy.ts` does not protect them. `/bookings/<uuid>` is deliberately public so guests can open their own booking.

**Booking status changes** go through `lib/bookings/lifecycle/` (transition rules, side-effect plan, effects). Don't update `Booking.status` directly.

**UI** is shadcn/ui (new-york style) + Radix UI primitives + Tailwind v4. Components are in `components/ui/`. Feature components live in subdirectories: `components/bookings/`, `components/kitesurfing/`, `components/lessons/`, etc. Toast notifications use `sonner`.

**Forms** use TanStack React Form with Zod schemas defined in `lib/validators.ts`. Shadcn components are added with `npx shadcn@latest add <component>`.

**Email** is sent via Resend (`resend` package). Templates are React Email components in `emails/`. The send helpers are in `emails/index.tsx`.

**Path alias**: `@/` maps to the project root.
