# Deploying Prep Pilot (Supabase cloud + Vercel)

A one-time setup, about 30 minutes. Do the steps in order; each ends with a check.

## 1. Create the Supabase project

1. At https://supabase.com/dashboard create a new project. Pick the region closest to you
   (for Bangladesh, Singapore or Mumbai). Save the database password in a password manager.
2. **Check:** the project dashboard opens and shows "Healthy".

## 2. Collect the keys and connection strings

From the project dashboard:

| Value | Where | Used for |
|---|---|---|
| Project URL | Project Settings → Data API | `NEXT_PUBLIC_SUPABASE_URL` |
| Publishable key (`sb_publishable_…`) | Project Settings → API Keys | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` |
| Secret key (`sb_secret_…`) | Project Settings → API Keys | `SUPABASE_SECRET_KEY` (server only, never share) |
| **Transaction pooler** URI (port 6543) | Connect button → Connection string | `DATABASE_URL` on Vercel (the app) |
| **Session pooler** URI (port 5432) | Connect button → Connection string | Running migrations and the seed from your PC |

Replace `[YOUR-PASSWORD]` in both URIs with the database password. Do **not** add `?pgbouncer=true`:
this app talks to Postgres through `node-postgres`, which already works with the transaction pooler.

## 3. Create the database tables

Run from the project folder on your PC, with the **session pooler** URI (PowerShell):

```powershell
$env:DATABASE_URL = "postgresql://postgres.<ref>:<password>@aws-0-<region>.pooler.supabase.com:5432/postgres"
npx prisma migrate deploy   # creates every table, pgvector, and the RLS lockdown
npm run db:seed             # sample tracks, questions and mock exams
Remove-Item Env:DATABASE_URL
```

**Check:** `migrate deploy` ends with "All migrations have been successfully applied", and Table Editor
shows `tracks`, `questions`, `resources`, `resource_chunks`, `rate_limits` and the rest.

## 4. Create the storage bucket

Storage → New bucket:

- Name: `resources`
- Public bucket: **off**
- Restrict file size: **50 MB** (the free plan maximum)
- Allowed MIME types: `application/pdf`

**Check:** the bucket is listed with a lock icon (private).

## 5. Configure sign-in

Authentication → URL Configuration:

- Site URL: your Vercel URL, e.g. `https://prep-pilot.vercel.app` (update it after step 6 if you don't know it yet).
- Redirect URLs: add the same URL followed by `/**`.

Authentication → Sign In / Providers → Email:

- "Confirm email" on is safest: after signing up, click the link in the email, then sign in.
- **While the app is personal:** create your account, then turn **off** "Allow new users to sign up".
  Otherwise anyone who finds the URL can register and use your Gemini quota.

**Check:** after step 6, you can sign up, confirm, and sign in on the live site.

## 6. Deploy on Vercel

1. At https://vercel.com/new import the GitHub repository. Framework: Next.js (detected).
2. Add these Environment Variables (Production and Preview):

   | Name | Value |
   |---|---|
   | `DATABASE_URL` | transaction pooler URI (port 6543) |
   | `NEXT_PUBLIC_SUPABASE_URL` | Project URL |
   | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | publishable key |
   | `SUPABASE_SECRET_KEY` | secret key |
   | `GEMINI_API_KEY` | your key from https://aistudio.google.com/apikey |
   | `GEMINI_MODEL`, `GEMINI_EMBEDDING_MODEL` | optional, leave unset |

3. Deploy. **Check:** the build log ends with the route list and the site opens.

## 7. Smoke test on the live site

1. Sign up / sign in → the dashboard shows both tracks.
2. Take a mock exam, submit → the result page, then `/progress` shows your accuracy.
3. Library → upload a PDF → refresh after a minute → "Searchable by the AI tutor".
4. AI tutor → tick "Search my library" → ask about your PDF → the answer cites it.
5. Dashboard → "Learning path" → open a topic: the lesson appears (about 10 s the first time),
   "Official and free resources" lists links, and a practice answer is marked right or wrong.
6. Sign out, open `/learn/it-software-jobs` → you land on the login page.

## Good to know

- **Online resource search is optional.** It uses Gemini with Google Search grounding, which the
  free tier doesn't cover: without billing, "Find resources online" shows "Web search is temporarily
  unavailable." Lessons, the tutor, official links and the library keep working.
- **PDF uploads** go from the browser straight to Supabase Storage, so Vercel's request size limit
  doesn't apply; the 50 MB cap comes from the app and the bucket.
- **Indexing PDFs** waits out Gemini's free-tier embedding limit (30,000 tokens per minute), about
  one minute per 15–20 pages: a 109-page PDF took 6 minutes. It runs after the upload response
  inside Vercel's function time limit (300 s on Hobby), so PDFs over roughly 80 pages can be cut off
  and stay "Indexing…"; Re-index will be cut off the same way.
- **Tests run against the local database only** (`npx supabase start`, then override
  `DATABASE_URL` and the Supabase keys). Your `.env` points at the cloud; tests there write junk rows.
- **Future schema changes:** after pulling new migrations, repeat step 3 (`migrate deploy` only).
  Never run `prisma migrate dev` against the cloud database.
- **Secrets:** keep them only in Vercel and your local `.env`. If one leaks, rotate it in the
  Supabase or Google dashboard and update Vercel.
