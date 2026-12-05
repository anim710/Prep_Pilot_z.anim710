# Prep Pilot

A personal, AI-assisted preparation platform for job exams, interviews and languages.
The first tracks are Bangladesh Bank AD and IT/Software jobs.

## Stack

- Next.js (App Router) + React + TypeScript, Tailwind CSS
- Supabase (Postgres, Auth, Storage) with Prisma
- Google Gemini behind a provider-agnostic AI layer
- Vitest for tests

## Getting started

Requires Node.js 22+ and Docker Desktop (for the local Supabase stack).

```bash
npm install
cp .env.example .env          # then set SUPABASE_SECRET_KEY (see below)
npx supabase start            # local Postgres, Auth, Storage (first run downloads images)
npx supabase status           # copy SECRET_KEY into .env as SUPABASE_SECRET_KEY
npm run db:migrate            # apply Prisma migrations
npm run db:seed               # load sample tracks, questions and mock exams
npm run dev                   # http://localhost:3000
```

Supabase Studio (database browser) runs at http://127.0.0.1:54323.

To put the app online (Supabase cloud + Vercel), follow [docs/DEPLOY.md](docs/DEPLOY.md).

### Database notes

- Prisma owns the schema (`prisma/schema.prisma`, migrations in `prisma/migrations`).
- All app tables are locked out of Supabase's public Data API (RLS on, no grants).
  The app reads data only on the server through Prisma. `tests/integration/api-lockdown.test.ts` enforces this.
- Integration tests run against the real local database: keep `npx supabase start` running for `npm test`.

### AI notes

- Set `GEMINI_API_KEY` in `.env` (free key: https://aistudio.google.com/apikey). Without it the app works and
  AI features show a "not set up" message.
- PDFs upload from the browser straight to Supabase Storage with a one-time signed URL (no server
  request-size limit); the server then checks the stored bytes before saving the record.
- Uploaded PDFs are indexed for search after upload: text is extracted (unpdf), split into passages and
  embedded with Gemini into pgvector (`resource_chunks`). The library page shows each PDF's status, with a
  Re-index button. Scanned PDFs (images only) have no text and can't be indexed yet.
- In the AI tutor, "Search my library" answers from your passages and lists the sources.
- Changing `GEMINI_EMBEDDING_MODEL` means re-indexing every PDF.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Start the dev server |
| `npm run lint` | ESLint |
| `npm run typecheck` | Generate Next route types, then `tsc --noEmit` |
| `npm test` | Run Vitest once |
| `npm run build` | Production build |
