-- CreateEnum
CREATE TYPE "QuestionOrigin" AS ENUM ('PREVIOUS_PAPER', 'ADMIN', 'AI_GENERATED', 'IMPORT');

-- CreateEnum
CREATE TYPE "ContentLicense" AS ENUM ('UNKNOWN', 'PUBLIC_DOMAIN', 'GOVT_OPEN', 'CC_BY', 'CC_BY_SA', 'PERMISSION_GRANTED', 'LINK_ONLY', 'ALL_RIGHTS_RESERVED');

-- AlterTable
ALTER TABLE "questions" ADD COLUMN     "contentHash" TEXT,
ADD COLUMN     "examYear" INTEGER,
ADD COLUMN     "keyPoints" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "license" "ContentLicense" NOT NULL DEFAULT 'UNKNOWN',
ADD COLUMN     "modelAnswer" TEXT,
ADD COLUMN     "numericAnswer" DECIMAL(14,4),
ADD COLUMN     "numericTolerance" DECIMAL(14,4),
ADD COLUMN     "origin" "QuestionOrigin" NOT NULL DEFAULT 'ADMIN',
ADD COLUMN     "reviewNote" TEXT,
ADD COLUMN     "reviewedAt" TIMESTAMPTZ,
ADD COLUMN     "reviewedBy" UUID,
ADD COLUMN     "sourceUrl" TEXT,
ADD COLUMN     "type" "QuestionType" NOT NULL DEFAULT 'MCQ';


ALTER TABLE "questions"
  ADD CONSTRAINT "questions_key_points_check" CHECK ("keyPoints" IS NOT NULL),
  -- A numerical key exists exactly for NUMERICAL questions.
  ADD CONSTRAINT "questions_numeric_check" CHECK (
    ("type" = 'NUMERICAL') = ("numericAnswer" IS NOT NULL)
    AND ("numericTolerance" IS NULL OR ("type" = 'NUMERICAL' AND "numericTolerance" >= 0))
  ),
  ADD CONSTRAINT "questions_model_answer_check" CHECK (
    "type" NOT IN ('WRITTEN', 'CODING') OR length(btrim("modelAnswer")) > 0
  ),
  -- Only real previous-paper questions carry an exam year, so AI questions can't pose as past papers.
  ADD CONSTRAINT "questions_exam_year_check" CHECK (
    "examYear" IS NULL OR ("origin" = 'PREVIOUS_PAPER' AND "examYear" BETWEEN 1950 AND 2100)
  ),
  ADD CONSTRAINT "questions_ai_review_check" CHECK (
    "origin" <> 'AI_GENERATED' OR "status" <> 'APPROVED' OR "reviewedBy" IS NOT NULL
  ),
  -- Copied exam questions are published only with permission or an open license.
  ADD CONSTRAINT "questions_previous_paper_license_check" CHECK (
    "origin" <> 'PREVIOUS_PAPER' OR "status" <> 'APPROVED'
    OR "license" IN ('PUBLIC_DOMAIN', 'GOVT_OPEN', 'CC_BY', 'CC_BY_SA', 'PERMISSION_GRANTED')
  ),
  ADD CONSTRAINT "questions_source_url_check" CHECK ("sourceUrl" IS NULL OR "sourceUrl" ~ '^https?://');

-- Exact duplicates are refused among live questions; a rejected copy doesn't block a fixed one.
-- Hashes are filled by the app (seed, import, scripts/backfill-question-hashes.ts); NULLs never collide.
CREATE UNIQUE INDEX "questions_content_hash_live_key" ON "questions"("contentHash") WHERE "status" <> 'REJECTED';
CREATE INDEX "questions_status_origin_createdAt_idx" ON "questions"("status", "origin", "createdAt");
