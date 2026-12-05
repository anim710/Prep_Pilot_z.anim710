# Prep Pilot

A personal, AI-assisted preparation platform for job exams, interviews and languages.
The first tracks are Bangladesh Bank AD and IT/Software jobs.

## Stack

- Next.js (App Router) + React + TypeScript, Tailwind CSS
- Supabase (Postgres, Auth, Storage) with Prisma
- Google Gemini behind a provider-agnostic AI layer
- Vitest for tests

## Getting started

Requires Node.js 22+.

```bash
npm install
npm run dev        # http://localhost:3000
```

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Start the dev server |
| `npm run lint` | ESLint |
| `npm run typecheck` | Generate Next route types, then `tsc --noEmit` |
| `npm test` | Run Vitest once |
| `npm run build` | Production build |
