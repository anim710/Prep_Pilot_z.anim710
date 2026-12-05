# Plan: Exam Intelligence and Resource Intelligence

Status: **proposal, awaiting decisions in §8**. No code or schema changes have been made for it yet.

## 1. What exists today (reused, not rewritten)

| Spec area | Already built | Where |
|---|---|---|
| Categories | `TrackCategory` enum: GOVT_JOB, BANK_JOB, IT_JOB, LANGUAGE, ACADEMIC, OTHER | `prisma/schema.prisma` |
| Exam template | `Exam` (duration, marks per question, negative mark) + `ExamSection` (subject, question count) | schema, `src/server/exams/service.ts` |
| Paper assembly | Picks APPROVED questions per section, no repeats within a paper, inside a transaction with an advisory lock | `startAttempt` |
| Marking | Deterministic: integer hundredths, negative marking | `src/server/exams/scoring.ts` |
| Timer / autosave | Deadline stored on the server; each answer saved on the server | `saveAnswer`, `submitAttempt` |
| Answer keys | Never selected for the candidate view | `getAttemptForTaking` |
| Draft AI questions | `QuestionStatus` DRAFT / APPROVED / REJECTED | schema |
| Private library | PDF/link upload, private Storage bucket, owner-scoped queries | `src/server/resources` |
| Indexing / RAG | unpdf extraction, page-preserving chunks, pgvector(768) Gemini embeddings, tutor with citations | `src/server/library-search`, `src/server/ai/tutor.ts` |
| AI provider | `AiProvider` interface (generate, embed, searchWeb) | `src/server/ai/provider.ts` |
| Web search | Gemini grounded search, cached per topic | `TopicWebSearch`, `findWebResources` |
| Progress | Topic mastery, weak topics | `src/server/progress` |
| Data API lockdown | `anon`/`authenticated` have no table privileges; the app connects server-side | migration `lock_down_data_api` |

Gaps: versioned blueprints, non-MCQ types, difficulty distribution, exam modes, previous papers, roles/admin,
shared curated resources, search provider abstraction, job queue (indexing runs in `after()` inside the request),
OCR, local embeddings, generated-material review.

## 2. Architecture

```
Next.js app (Vercel)                         Postgres (Supabase)                 Worker (container, Python)
  pages / server actions  ──service layer──▶  tables + pgvector + jobs   ◀──poll── PDF text / Tesseract (eng+ben)
  SearchProvider (Tavily|Serper)              RLS on, no client grants             local embedding model
  AiProvider (Gemini, swappable)    ──HTTP /embed (shared secret, timeout)──────▶   (query embeddings)
```

- **Transport stays as Server Actions** (the project's existing convention), plus route handlers only where a URL is
  required (file download). Each action: Zod schema → `getCurrentUser()`/`requireRole()` → service →
  `ActionResult`. See §5.
- **Search is separate from AI.** New `SearchProvider` interface; `AiProvider.searchWeb` is removed after migration.
  Gemini only summarises results the search provider returned, so citations are the provider's URLs.
- **Document processing leaves the request.** A `processing_jobs` table; the worker claims jobs with
  `FOR UPDATE SKIP LOCKED`, retries with backoff, and is idempotent per `idempotency_key`. Replaces `after()`.
- **Authorization**: `user_roles` table (ADMIN, REVIEWER) checked in the data access layer by `requireRole()`.
  All new tables get `ENABLE ROW LEVEL SECURITY` with no policies (deny-all for `anon`/`authenticated`) as
  defence in depth; the server role does the work and every service query is scoped by owner/role.
- **Private uploads** stay in the existing owner-scoped `resources` table and private bucket. Shared curated material
  lives in a separate `catalog_resources` table so a bug in one can't expose the other.

## 3. Domain rules

### Blueprints
- `Exam` remains the stable identity (URL, track). Its rules move to **`exam_blueprints`**, versioned
  (`version` 1..n). A published blueprint is immutable; editing creates a new draft version. Exactly one PUBLISHED
  per exam (partial unique index). Each attempt records the blueprint it was built from, so old results stay
  reproducible.
- Navigation rules (Zod-validated JSON): `allowSkip`, `allowReviewFlag`, `allowBackNavigation`,
  `sectionLocked` (sections in order, each with its own time limit), `autoSubmit` (always true for full simulation).
- Section rules: subject, question count, allowed question types, difficulty mix (EASY/MEDIUM/HARD percentages,
  CHECK sum = 100), optional per-section marks/negative marks overriding the blueprint's, optional time limit.
- `total_marks` is stored and checked against the sum of the sections when publishing (service-level, tested).
- Each blueprint keeps source references (notice URL, year) for the exam pattern it copies.

### Question types
| Type | Answer stored | Marking |
|---|---|---|
| MCQ | option id | exact; negative mark if wrong |
| NUMERICAL | decimal | correct if `|answer − key| ≤ tolerance`; compared as scaled integers |
| WRITTEN | text | **not auto-scored**: attempt shows "provisional"; reviewer/self assessment later |
| CODING | code text | **deferred**: needs a sandbox (§8) |

"Language questions" are MCQ/WRITTEN questions in language tracks, not a separate type.

### Assembly (`assemblePaper`, pure function, injectable `random`)
Per section: split `questionCount` across difficulties by largest-remainder rounding; draw from APPROVED questions
of allowed types for the section's subject, excluding already chosen ids. If a bucket is short the call fails with
`NOT_ENOUGH_QUESTIONS` listing each deficit (shown to admins), unless the blueprint sets
`allowDifficultyFallback`, in which case the nearest difficulty fills the gap. Previous-paper mode uses the paper's
fixed item list instead.

### Modes
| Mode | Paper | Timer | Feedback |
|---|---|---|---|
| PRACTICE | topic questions (existing `/learn` practice) | none | per question |
| SECTIONAL | one blueprint section | section limit | at submit |
| FULL | whole blueprint | blueprint duration, auto-submit | at submit |
| PREVIOUS_PAPER | a stored paper, fixed order | paper duration | at submit |
| ADAPTIVE | weak topics from `progress/mastery.ts` | none | per question, unscored |

### Timing
The server deadline is authoritative. Saves after `deadline + 5 s grace` are rejected. Auto-submit happens (a) on any
read/save of an expired attempt and (b) by a scheduled sweep (Vercel Cron → route handler with a secret, or pg_cron)
for abandoned attempts. `submitAttempt` is already idempotent (claim via `updateMany` on IN_PROGRESS). The client
timer shows `deadline − serverNow` using an offset measured from the server response.

### Question bank hygiene
- `content_hash` = SHA-256 of the normalised stem (Unicode NFC, Bangla digits → ASCII, case-folded, punctuation and
  whitespace collapsed) + sorted normalised options. Unique among non-rejected questions → exact duplicates rejected
  at import. Near duplicates (embedding cosine ≥ 0.92) are flagged for review, never auto-dropped.
- Origin: PREVIOUS_PAPER, ADMIN, AI_GENERATED, IMPORT. DB CHECK: an AI_GENERATED question cannot be APPROVED without
  `reviewed_by`.
- Bulk import: JSON/CSV validated row by row → DRAFT questions + a report (created / duplicate / invalid with reason).
- PDF/scanned paper: job extracts text (OCR when no text layer) → AI proposes structured questions → DRAFT for review.
  Extraction output is never published automatically.

### Resources
- `sources`: organisation, kind (OFFICIAL_GOVT, RECRUITMENT_AUTHORITY, EDUCATIONAL, OER, OTHER), domain (unique),
  approved flag, search config (include domains, query template).
- `catalog_resources`: normalised URL (unique), content hash, source, topic, publication date, licence
  (UNKNOWN, PUBLIC_DOMAIN, GOVT_OPEN, CC_BY, CC_BY_SA, LINK_ONLY, ALL_RIGHTS_RESERVED), `redistribution_allowed`,
  status (DISCOVERED → PENDING_REVIEW → APPROVED/REJECTED), sensitivity (STANDARD, AUTHORITATIVE).
  AUTHORITATIVE (official notices, previous papers, answer keys) **always** needs an ADMIN approval.
  Files are stored only when redistribution is allowed; otherwise learners get the link.
- URL validation: http(s) only; when the worker fetches a page it resolves DNS and refuses private, loopback and
  link-local addresses (SSRF), caps size and time, and follows at most 3 redirects with the same checks.
- Publication date: from the page's metadata or the PDF's properties when present, else entered by the reviewer.

### Search
- `SearchProvider.search({ query, includeDomains?, maxResults })` → `{ title, url, snippet, publishedAt? }[]`.
  Tavily first (free monthly credits, no card), Serper as the second implementation. Chosen via env, validated at
  startup.
- Cache: `search_cache` keyed by (provider, hash of normalised query + config), TTL 7 days.
- Quota: reuse `createRateLimiter` / `rate_limits` with a monthly window per provider. When the quota is used up or the
  provider fails: serve the stale cache if present, else return `SEARCH_UNAVAILABLE` and the UI says "try later".
  Never retry a 429/quota error.
- Discovery results enter `catalog_resources` as DISCOVERED, only from approved sources' domains unless an admin runs
  an open search.

### Documents and embeddings
- Worker: PDF text with page numbers (library per §8.1), Tesseract (`eng+ben`) for pages without a text layer, the
  existing chunking rules (ported, same test cases), a local multilingual embedding model.
- New embedding column per model (`embedding_v2 vector(N)`) with an HNSW cosine index; backfill, switch reads, then
  drop the old column (expand → migrate → contract). The tutor embeds the query through the worker's `/embed`.
- RAG: the tutor searches private library chunks **and** APPROVED catalog chunks, and cites title + page.

### Generated materials
`generated_materials` (topic, kind: SUMMARY, NOTES, FLASHCARDS, MCQ, PRACTICE, EXPLANATION, REVISION; JSON content
validated by a per-kind schema; source references [{catalogResourceId, page}]; model; prompt version; status
DRAFT/APPROVED/REJECTED; reviewer). Learners see APPROVED material as "verified" and DRAFT as "AI draft, unverified".
Generated MCQs become `questions` with origin AI_GENERATED, status DRAFT.

## 4. Database migration plan

Each step is one Prisma migration, applied locally first, expand-only until the contract step. No edits to applied
migrations. All new tables: RLS on, no grants to `anon`/`authenticated` (the default privileges already revoke them).

| # | Migration | Changes | Backfill / safety |
|---|---|---|---|
| M1 | `add_roles` | enum `app_role`; `user_roles(user_id, role)` PK both | First admin inserted by hand (SQL added to DEPLOY.md) |
| M2 | `add_blueprints` | `exam_blueprints`, `blueprint_sections`; enums `blueprint_status`, `exam_mode`; `exam_attempts.blueprint_id` (nullable), `mode` default FULL; `TrackCategory` + `APTITUDE` | Data step: one PUBLISHED v1 blueprint per existing exam from its columns + sections; set `blueprint_id` on existing attempts |
| M3 | `extend_questions` | enums `question_type`, `question_origin`; questions: `type` default MCQ, `origin` default ADMIN, `source_id`, `exam_year`, `content_hash`, `numeric_answer`, `numeric_tolerance`, `reviewed_by`, `reviewed_at`; CHECKs (numeric fields only for NUMERICAL; AI approval needs reviewer); partial unique index on `content_hash` where status ≠ REJECTED | Backfill hashes with a script before creating the unique index; report collisions instead of failing |
| M4 | `extend_attempt_answers` | attempt_questions: `numeric_answer`, `text_answer`, `marked_for_review`, `answered_at`, `awarded_marks`; `exam_attempts.section_id`, `paper_id` | Nullable, no backfill |
| M5 | `add_question_papers` | `question_papers`, `question_paper_items` (paper, question, position, unique) | — |
| M6 | `add_sources_catalog` | `sources`, `catalog_resources`, `catalog_chunks`, `bookmarks`; enums for licence, status, sensitivity | — |
| M7 | `add_search_cache` | `search_cache` (unique provider + key, `expires_at` index) | `topic_web_searches` kept until M10 |
| M8 | `add_processing_jobs` | `processing_jobs` (kind, payload, status, attempts, run_after, locked_at, locked_by, last_error, idempotency_key unique); index (status, run_after) | — |
| M9 | `add_generated_materials`, `add_embedding_v2` | `generated_materials`; `embedding_v2 vector(N)` on both chunk tables + HNSW indexes | Re-index job per resource |
| M10 | contract (later, separate approval) | `exam_attempts.blueprint_id` NOT NULL; drop `exams.duration_minutes/marks_*`, `exam_sections`, `questions.source` text, old `embedding`, `topic_web_searches` | Only after code no longer reads them and a release has run |

`ALTER TYPE … ADD VALUE` can't share a transaction with statements that use the new value; such steps get their own
migration. Cloud migrations are applied only with explicit approval.

## 5. API (Server Actions; all return `ActionResult<T>`)

Auth column: U = signed-in user, R = REVIEWER or ADMIN, A = ADMIN. Every input has a strict Zod schema (unknown keys
rejected). Errors are domain codes mapped to bilingual messages; no internals leak. Lists use cursor pagination.

### Exams (candidate)
| Action | Auth | Input | Output | Errors |
|---|---|---|---|---|
| `startAttemptAction` | U | `{ examId, mode: FULL\|SECTIONAL\|PREVIOUS_PAPER, sectionId?, paperId? }` | `{ attemptId }` | NOT_FOUND, NOT_ENOUGH_QUESTIONS, NOT_PUBLISHED |
| `saveAnswerAction` (exists, extended) | U, owner | `{ attemptId, questionId, optionId? \| numeric? \| text?, markedForReview? }` | `{ savedAt }` | TIME_UP, SECTION_LOCKED, NOT_FOUND |
| `submitAttemptAction` (exists) | U, owner | `{ attemptId }` | redirect to result | NOT_FOUND |
| `getResult` (page loader, exists, extended) | U, owner | attemptId | score, provisional flag, per-section/difficulty/topic breakdown, time per section | NOT_FOUND |

### Question bank (admin)
| Action | Auth | Input | Output |
|---|---|---|---|
| `listQuestions` | R | filters: topic, type, status, origin, year, source; cursor | page of questions + next cursor |
| `upsertQuestionAction` | R | question with options/numeric key, explanation, source, year | `{ id }` (DRAFT) |
| `reviewQuestionAction` | R | `{ id, decision: APPROVE\|REJECT, note? }` | `{ status }` |
| `importQuestionsAction` | A | JSON/CSV file ≤ 2 MB | `{ created, duplicates[], invalid[{row, reason}] }` |
| `uploadQuestionPaperAction` | A | PDF ≤ 20 MB + exam, year, source | `{ jobId }` |
| `saveBlueprintDraftAction` / `publishBlueprintAction` | A | blueprint + sections | `{ blueprintId, version }`; publish errors: TOTAL_MISMATCH, POOL_TOO_SMALL |

### Resources
| Action | Auth | Input | Output |
|---|---|---|---|
| `upsertSourceAction` | A | organisation, kind, domain, search config | `{ id }` |
| `discoverResourcesAction` | A | `{ topicId, sourceIds? }` | `{ found, new, cached }`; SEARCH_UNAVAILABLE |
| `addCatalogResourceAction` | R | url or PDF, topic, source, licence, publishedAt | `{ id }` (PENDING_REVIEW) |
| `reviewCatalogResourceAction` | R (A for AUTHORITATIVE) | `{ id, decision, licence, redistributionAllowed }` | `{ status }` |
| `listCatalog` | U | topic, kind, source, text query; cursor | APPROVED only |
| `toggleBookmarkAction` | U | `{ catalogResourceId }` | `{ bookmarked }` |
| `generateMaterialAction` | R | `{ topicId, kind, catalogResourceIds[] }` | `{ jobId }` |
| `reviewMaterialAction` | R | `{ id, decision }` | `{ status }` |

### Worker HTTP (internal only)
`POST /embed` on the worker: `Authorization: Bearer <WORKER_TOKEN>`, `{ texts: string[≤32] }` →
`{ vectors: number[N][] }`; 5 s timeout and one retry from the app; a 503 maps to `AI_UNAVAILABLE`.

## 6. Test plan

Integration tests run **only against the local Supabase stack** (127.0.0.1:54322). Real search/AI providers are
never called; fakes and recorded fixtures stand in.

| Area | Unit (pure) | Integration (local DB) |
|---|---|---|
| Assembly | difficulty split rounding; no duplicates; type filter; deficit report; fallback; seeded determinism | start by published blueprint version; concurrent starts → one attempt |
| Marking | MCQ ± negative; numerical tolerance edges; written → provisional; per-section overrides; exact decimal totals | submit is idempotent under two concurrent calls |
| Timing | grace boundary; section lock order; client offset maths | save after deadline rejected; sweep auto-submits once |
| Blueprints | total-marks check; difficulty sum | published blueprint cannot change; one PUBLISHED per exam |
| Question bank | normalisation (Bangla digits, NFC, punctuation); CSV/JSON row validation | duplicate hash rejected; AI question can't be approved without reviewer (CHECK) |
| Roles | — | non-admin calls to every admin action → FORBIDDEN |
| RLS | — | `anon` and `authenticated` keys get permission denied on every new table |
| Resources | URL normalisation; SSRF guard (private, loopback, IPv6, redirect to private); licence/status transitions | AUTHORITATIVE approval by REVIEWER rejected; private resources never appear in catalog queries |
| Search | cache key stability; TTL; quota used up → stale cache → SEARCH_UNAVAILABLE | cache row reuse |
| Jobs | backoff schedule | two workers never claim the same job; failed job retries then FAILED |
| Worker (pytest) | page numbers preserved; OCR on a scanned fixture (eng + ben); chunk parity with the TS chunker; embedding dimension | — |
| E2E (browser) | — | full mock: start → answer → reload keeps answers → timer expiry auto-submits → report |

Local E2E needs a seeded test user, because sign-up is disabled on the local stack.

## 7. Phases (priority order from the spec)

Each phase ends with lint, typecheck, tests and build green, a review, and a commit/push.

1. **Blueprints + question bank**: M1–M3, M5; `requireRole`; admin question list/review/import; duplicate
   detection. Check: assembly/marking/bank tests; existing exams still start from their v1 blueprint.
2. **Full mock simulation**: M4; assembler with difficulty mix; NUMERICAL + WRITTEN; review flags; navigation and
   section locks; auto-submit sweep; detailed report; SECTIONAL and PREVIOUS_PAPER modes. Check: timing tests + E2E.
3. **Admin resource management**: M6; sources, catalog, review queue, licensing, bookmarks, catalog library page.
   Check: role/RLS/licence tests.
4. **Discovery**: M7; `SearchProvider` (Tavily, then Serper), cache, quota; move topic web search to it and remove
   `searchWeb` from `AiProvider`. Check: provider fakes, quota tests.
5. **Processing worker**: M8, M9 (embedding_v2); Python worker, OCR, local embeddings, `/embed`; replace `after()`;
   re-index existing PDFs. Check: pytest, job-claim concurrency test, search quality spot check (Bangla + English).
6. **RAG tutor**: tutor over private + approved catalog chunks with citations. Check: tutor tests with fakes.
7. **Analytics + adaptive**: per-topic/difficulty trends, time analysis, ADAPTIVE mode, generated-material pipeline.
   Then M10 contract.

## 8. Decisions needed before Phase 1

1. **PyMuPDF licence.** PyMuPDF is AGPL-3.0 (or a paid commercial licence). Running it in a network service can
   bring AGPL source obligations. Options: accept AGPL for the worker (publish its source), or use `pypdfium2`
   (Apache/BSD) for text extraction. Recommendation: pypdfium2 unless the worker's source can be public.
2. **Worker hosting.** Tesseract and a local embedding model can't run on Vercel functions. Needs an always-on
   container (a small VPS, or a free tier that allows a background process) or your own machine.
3. **Local embedding model.** Must handle Bangla. Candidates: `multilingual-e5-small` (384 dims, light) or `bge-m3`
   (1024 dims, better, ~2 GB RAM). Recommendation: e5-small first.
4. **Coding questions.** Running candidates' code needs an isolated sandbox (e.g. self-hosted Judge0). Recommendation:
   defer; store coding questions as WRITTEN until then.
5. **Written answers.** Self-assessment against a model answer, reviewer marking, or AI-suggested marks shown as
   provisional? Recommendation: self-assessment first; scores stay provisional.
6. **Existing AI lessons** (`topic_lessons`) are shown unreviewed today. Keep them labelled "AI draft, unverified",
   or hide them until approved? Recommendation: keep with the label.
7. **Previous papers' copyright.** Store question text from past papers, or link only? This decides what
   PREVIOUS_PAPER mode can show.
8. **API shape.** The plan keeps Server Actions (the codebase's convention) instead of a versioned REST API, because
   there is no external client. Say if a public `/v1` REST API is wanted (e.g. for a mobile app).
