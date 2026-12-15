# Secret Santa — Multi-Event Platform (سيكرت سانتا)

A production-ready, mobile-first (360px+), Arabic-RTL-first multi-event Secret Santa platform built with **Next.js App Router**, **TypeScript**, **Tailwind CSS**, and **PostgreSQL / Supabase**.

## Key Features
- **Arabic RTL First + English LTR**: Centralized translation dictionary (`src/lib/i18n/dictionary.ts`) with approved terminology (`My Events = الفعاليات`) and provisional Arabic terms tracked in `TRANSLATION_REVIEW.md` and `/settings`.
- **Multi-Event Isolation**: Concurrent independent events (Friends, Church, Family, University, Work) with isolated participants, draws, invitation tokens, exchange/reveal dates, and event-scoped admin permissions.
- **Public Registration (`/join/[eventId]`)**: Self-registration with accidental duplicate prevention, duplicate name clarification & admin review flagging, manual admin participant management, and automatic close on initial draw.
- **Cryptographic Draw Engine (`src/lib/draw-engine.ts`)**: Server-side randomized bijection enforcing zero self-gifts, optional mutual-exchange prevention, excluded pairs, and atomic transactional draws.
- **One-Time Private Invitations (`/reveal/[token]`)**: SHA-256 hashed tokens, AES-256-GCM encrypted links for unredeemed admin copying, single-use atomic redemption bound to an HTTP-only browser session cookie, admin replacement links without changing the draw, and browser-level screenshot/copy/blur protections.
- **Admin `SECRET SANTA` Lookup**: Password-verified (`scrypt` hashed in `platform_settings`), rate-limited, and logged to `admin_audit_logs` without consuming the participant's invitation.
- **Transactional Redraw**: Retires previous draw, revokes all prior invitation tokens, preserves participants and registration URL, and isolates other events.
- **Timezone-Aware Automatic Reveal (`/event-reveal/[eventId]`)**: Reveal scheduled strictly 24 hours after `exchange_at`, automatically rescheduled when exchange date changes, and executed idempotently via `/api/cron/reveals` + Next.js instrumentation scheduler.

## Local Quick Start
1. Copy `.env.example` to `.env.local` (optional — works out-of-the-box locally using built-in PostgreSQL via PGlite in `.data/pglite`).
2. Start the server:
   ```bash
   npm run dev
   ```
3. Run the acceptance test suite:
   ```bash
   npx tsx --test tests/acceptance.test.ts
   ```

## Production Deployment (Vercel + Supabase)
1. Apply `supabase/migrations/001_initial_schema.sql` and `supabase/migrations/002_rls_policies.sql` to your Supabase PostgreSQL project.
2. Configure `DATABASE_URL`, `APP_SECRET`, `TOKEN_ENCRYPTION_KEY`, and `CRON_SECRET` in Vercel environment variables.
3. `vercel.json` schedules a daily fallback cron on `/api/cron/reveals` (`0 0 * * *`, compatible with Vercel Hobby), while due reveals also publish automatically on demand whenever `/event-reveal/[eventId]`, `/api/events/[eventId]/public-reveal`, or event dashboards are visited.
