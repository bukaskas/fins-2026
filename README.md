# Fins

Operations app for Fins, a kitesurfing centre, beach club and restaurant near Ain Sokhna, Egypt. It runs bookings, day use, kitesurfing lessons, rentals and inventory, orders and payments, the wallet ledger, accounting, and the public site.

- **Product context** (users, booking flow, principles): [`PRODUCT.md`](PRODUCT.md)
- **Architecture and conventions** for contributors and coding agents: [`CLAUDE.md`](CLAUDE.md) / [`AGENTS.md`](AGENTS.md)
- **Design system**: [`.claude/design-system/MASTER.md`](.claude/design-system/MASTER.md), with per-page overrides in `.claude/design-system/pages/`

## Stack

Next.js (App Router, server actions) · Prisma on Neon Postgres · NextAuth v4 · shadcn/ui + Tailwind v4 · Resend + React Email · Flash payment gateway · Vercel (hosting and cron)

## Getting started

```bash
npm install          # also runs prisma generate
npm run dev          # http://localhost:3000
npm test -- --run    # Vitest unit tests (lib/**/*.test.ts)
npm run lint
```

Needs a `.env` with `DATABASE_URL` (and `DATABASE_URL_UNPOOLED`), `NEXTAUTH_SECRET`, `NEXTAUTH_URL`, `RESEND_API_KEY`, and the `FLASH_*` gateway settings read in `lib/flash.ts`.

`npm run build` runs `prisma migrate deploy` first, so it applies pending migrations to the database in `DATABASE_URL`.

# Database Documentation

## Overview

This database supports:

- User auth and roles
- Sales (`Order`, `OrderLine`)
- Settlement (`Payment`, `PaymentAllocation`)
- Credit accounting with **Wallet + Ledger** (`UserWallet`, `WalletLedger`)
- Operations: lessons, beach visits, rentals, inventory

---

## Core Domains

## 1) Identity & Access

### `User`

Main account record.

Key fields:

- `email` (unique)
- `password`
- `role` (`ADMIN`, `STAFF`, `ACCOUNTANT`, `INSTRUCTOR`, `KITER`, `OWNER`, `MEMBER`, `DAYPASS`, `RECEPTION`)

Relations:

- auth (`Account`, `Session`)
- commerce (`orders`, `payments`)
- operations (`lessonBookings`, `beachVisits`, `rentals`)
- wallet (`wallets`, `walletLedgerOwned`, `walletLedgerActor`)

### `Account`, `Session`, `VerificationToken`

Auth/session infrastructure (NextAuth-style).

---

## 2) Membership

### `Member`

Membership validity per user (`validUntil`, `membershipType`).

Used by beach check-in logic:

- If active membership => no charge / member flow.

---

## 3) Products, Orders, Payments

### `Product`

Sellable items.

- `type`: `SERVICE` or `BUNDLE_CREDIT`
- `creditUnits`, `creditValidDays` used for credit-like products

### `Order`

Commercial charge container.

- `status`: `OPEN | PARTIAL | PAID | CANCELED`
- `totalCents`

### `OrderLine`

Line-level sold item.

- snapshot pricing: `unitPriceCents`, `lineTotalCents`
- optional `creditUnitsEach` snapshot for bundle products

### `Payment`

Incoming money event (`method`, `amountCents`, `reference`).

### `PaymentAllocation`

Maps payment amounts to specific orders.

- enables partial settlement and order-level paid tracking

---

## 4) Wallet + Ledger (Credit Accounting)

## Why

Replaces mutable credit counters with append-only events.

### `UserWallet`

Current balance bucket per user and wallet type.

- unique per (`userId`, `type`)
- `type`: `BEACH_USE` | `LESSON_HOURS`
- `unit`: `ENTRY` | `HOUR`
- `balance`: cached current balance

### `WalletLedger`

Immutable movement log (audit trail).

Fields:

- `delta` (signed): `+` credit, `-` consumption
- `balanceAfter`
- `reason`: `PURCHASE`, `CONSUMPTION`, `ADJUSTMENT`, `REFUND`, `EXPIRY`, `MIGRATION`
- optional refs:
  - `orderId`, `orderLineId`, `paymentId`
  - `lessonBookingId`, `beachVisitId`, `rentalId`
- `userId` = wallet owner
- `actorId` = who performed action (staff/admin/system)

### Semantic migration

- old `totalUnits / unitsUsed / remainingUnits`
- now:
  - movements in `WalletLedger.delta`
  - current value in `UserWallet.balance` (derived from ledger, cached in wallet)

---

## 5) Lessons

### `LessonSession`

Scheduled slot:

- `startsAt`, `endsAt`, `lessonType`, `capacity`, `instructorId`

### `LessonBooking`

Guest reservation in a session:

- status lifecycle (`RESERVED`, `CONFIRMED`, `COMPLETED`, etc.)
- wallet consumption is linked via `WalletLedger.lessonBookingId`

---

## 6) Beach Use

### `BeachVisit`

Visit/check-in record:

- `type` (`REGULAR`, `LOCAL`, `MEMBER_FREE`)
- `status` (`OPEN`, `COMPLETED`, `CANCELED`)
- wallet consumption linked via `WalletLedger.beachVisitId`

---

## 7) Rentals & Inventory

### `Rental`, `RentalLine`

Rental transaction and rented items with pricing.

### `InventoryItem`

Stock and availability by category/condition.

### `InventoryMovement`

Stock movement audit (`IN`, `OUT`, `ADJUSTMENT`, etc.), optional actor.

---

## Main Business Flows

## A) Product purchase

1. Create `Order` + `OrderLine`.
2. If product grants credits:
   - create/find `UserWallet`
   - post `WalletLedger` with `delta > 0`, `reason = PURCHASE`, refs to `order/orderLine`
   - update wallet `balance`

## B) Payment settlement

1. Create `Payment`.
2. Allocate to oldest open orders via `PaymentAllocation`.
3. Update `Order.status` to `OPEN/PARTIAL/PAID`.

## C) Credit consumption (lesson/beach/rental)

1. Validate sufficient wallet balance.
2. Post `WalletLedger` with `delta < 0`, `reason = CONSUMPTION`, link activity id.
3. Update `UserWallet.balance`.

---

## Conventions

- Money is stored in integer cents (`*Cents`).
- Wallet units are decimal (`ENTRY` / `HOUR`) for fractional consumption support.
- Ledger is append-only; avoid in-place edits for auditability.
- Use idempotency keys when posting ledger entries from retryable operations.

---

## Operational Notes

- Keep old credit tables only during migration/cutover.
- After full cutover, use wallet/ledger as single source of truth for credit balances.
- Add DB constraints/indexes for fast lookups on `userId`, `walletId`, `occurredAt`.

## Bookings

`Booking` holds guest bookings for every service sold (the `service` field; see `PRODUCT.md`). Status changes go through `lib/bookings/lifecycle/`; payment deadlines live in `lib/bookings/payment-window.ts`, and the hourly cron at `app/api/cron/cancel-expired-bookings` expires overdue ones. See `PRODUCT.md` for the status flow.
