-- CreateEnum
CREATE TYPE "BlueprintStatus" AS ENUM ('DRAFT', 'PUBLISHED', 'RETIRED');

-- CreateEnum
CREATE TYPE "ExamMode" AS ENUM ('FULL', 'SECTIONAL', 'PREVIOUS_PAPER', 'PRACTICE', 'ADAPTIVE');

-- CreateEnum
CREATE TYPE "QuestionType" AS ENUM ('MCQ', 'NUMERICAL', 'WRITTEN', 'CODING');

-- AlterEnum
ALTER TYPE "TrackCategory" ADD VALUE 'APTITUDE';

-- AlterTable
ALTER TABLE "exam_attempts" ADD COLUMN     "blueprintId" UUID,
ADD COLUMN     "mode" "ExamMode" NOT NULL DEFAULT 'FULL';

-- CreateTable
CREATE TABLE "exam_blueprints" (
    "id" UUID NOT NULL,
    "examId" UUID NOT NULL,
    "version" INTEGER NOT NULL,
    "status" "BlueprintStatus" NOT NULL DEFAULT 'DRAFT',
    "durationMinutes" INTEGER NOT NULL,
    "totalMarks" DECIMAL(7,2) NOT NULL,
    "marksPerQuestion" DECIMAL(5,2) NOT NULL,
    "negativeMarkPerWrong" DECIMAL(5,2) NOT NULL,
    "rules" JSONB NOT NULL,
    "sourceRefs" JSONB NOT NULL DEFAULT '[]',
    "publishedAt" TIMESTAMPTZ,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "exam_blueprints_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "blueprint_sections" (
    "id" UUID NOT NULL,
    "blueprintId" UUID NOT NULL,
    "subjectId" UUID NOT NULL,
    "position" INTEGER NOT NULL,
    "questionCount" INTEGER NOT NULL,
    "questionTypes" "QuestionType"[] DEFAULT ARRAY['MCQ']::"QuestionType"[],
    "easyPercent" INTEGER,
    "mediumPercent" INTEGER,
    "hardPercent" INTEGER,
    "marksPerQuestion" DECIMAL(5,2),
    "negativeMarkPerWrong" DECIMAL(5,2),
    "timeLimitMinutes" INTEGER,

    CONSTRAINT "blueprint_sections_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "exam_blueprints_examId_version_key" ON "exam_blueprints"("examId", "version");

-- CreateIndex
CREATE UNIQUE INDEX "blueprint_sections_blueprintId_position_key" ON "blueprint_sections"("blueprintId", "position");

-- AddForeignKey
ALTER TABLE "exam_attempts" ADD CONSTRAINT "exam_attempts_blueprintId_fkey" FOREIGN KEY ("blueprintId") REFERENCES "exam_blueprints"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exam_blueprints" ADD CONSTRAINT "exam_blueprints_examId_fkey" FOREIGN KEY ("examId") REFERENCES "exams"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "blueprint_sections" ADD CONSTRAINT "blueprint_sections_blueprintId_fkey" FOREIGN KEY ("blueprintId") REFERENCES "exam_blueprints"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "blueprint_sections" ADD CONSTRAINT "blueprint_sections_subjectId_fkey" FOREIGN KEY ("subjectId") REFERENCES "subjects"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


CREATE INDEX "exam_attempts_blueprintId_idx" ON "exam_attempts"("blueprintId");

-- At most one published version per exam.
CREATE UNIQUE INDEX "exam_blueprints_one_published_per_exam" ON "exam_blueprints"("examId") WHERE "status" = 'PUBLISHED';

ALTER TABLE "exam_blueprints"
  ADD CONSTRAINT "exam_blueprints_values_check" CHECK (
    "version" > 0 AND "durationMinutes" > 0 AND "totalMarks" > 0
    AND "marksPerQuestion" >= 0 AND "negativeMarkPerWrong" >= 0
  ),
  ADD CONSTRAINT "exam_blueprints_json_check" CHECK (jsonb_typeof("rules") = 'object' AND jsonb_typeof("sourceRefs") = 'array'),
  ADD CONSTRAINT "exam_blueprints_published_at_check" CHECK (("status" = 'DRAFT') = ("publishedAt" IS NULL));

ALTER TABLE "blueprint_sections"
  ADD CONSTRAINT "blueprint_sections_values_check" CHECK (
    "position" >= 0 AND "questionCount" > 0
    AND "questionTypes" IS NOT NULL AND cardinality("questionTypes") > 0
    AND ("marksPerQuestion" IS NULL OR "marksPerQuestion" >= 0)
    AND ("negativeMarkPerWrong" IS NULL OR "negativeMarkPerWrong" >= 0)
    AND ("timeLimitMinutes" IS NULL OR "timeLimitMinutes" > 0)
  ),
  -- Either no difficulty mix, or a full one that adds up to 100%.
  ADD CONSTRAINT "blueprint_sections_difficulty_check" CHECK (
    ("easyPercent" IS NULL AND "mediumPercent" IS NULL AND "hardPercent" IS NULL)
    OR ("easyPercent" BETWEEN 0 AND 100 AND "mediumPercent" BETWEEN 0 AND 100 AND "hardPercent" BETWEEN 0 AND 100
        AND "easyPercent" + "mediumPercent" + "hardPercent" = 100)
  );

-- Backfill: each existing exam's current rules become its published version 1.
INSERT INTO "exam_blueprints" ("id", "examId", "version", "status", "durationMinutes", "totalMarks", "marksPerQuestion",
                               "negativeMarkPerWrong", "rules", "publishedAt")
SELECT gen_random_uuid(), e."id", 1, 'PUBLISHED', e."durationMinutes",
       e."marksPerQuestion" * (SELECT COALESCE(SUM(s."questionCount"), 0) FROM "exam_sections" s WHERE s."examId" = e."id"),
       e."marksPerQuestion", e."negativeMarkPerWrong",
       '{"allowSkip":true,"allowReviewFlag":true,"allowBackNavigation":true,"sectionLocked":false,"autoSubmit":true,"allowDifficultyFallback":false}',
       CURRENT_TIMESTAMP
FROM "exams" e
WHERE EXISTS (SELECT 1 FROM "exam_sections" s WHERE s."examId" = e."id");

INSERT INTO "blueprint_sections" ("id", "blueprintId", "subjectId", "position", "questionCount")
SELECT gen_random_uuid(), b."id", s."subjectId", s."position", s."questionCount"
FROM "exam_sections" s JOIN "exam_blueprints" b ON b."examId" = s."examId" AND b."version" = 1;

UPDATE "exam_attempts" a SET "blueprintId" = b."id"
FROM "exam_blueprints" b WHERE b."examId" = a."examId" AND b."version" = 1;

-- Published and retired versions are frozen: only DRAFT -> PUBLISHED -> RETIRED moves are allowed,
-- and their sections can't change. Old results depend on them.
CREATE FUNCTION "exam_blueprints_freeze"() RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF OLD."status" = 'DRAFT' THEN
    RETURN NEW;
  END IF;
  IF OLD."status" = 'PUBLISHED' AND NEW."status" = 'RETIRED'
     AND (to_jsonb(NEW) - 'status') = (to_jsonb(OLD) - 'status') THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'Blueprint % is % and cannot be changed', OLD."id", OLD."status" USING ERRCODE = 'check_violation';
END $$;

CREATE TRIGGER "exam_blueprints_freeze" BEFORE UPDATE ON "exam_blueprints"
  FOR EACH ROW EXECUTE FUNCTION "exam_blueprints_freeze"();

CREATE FUNCTION "blueprint_sections_freeze"() RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  blueprint_status text;
BEGIN
  SELECT b."status"::text INTO blueprint_status FROM public."exam_blueprints" b
  WHERE b."id" = COALESCE(NEW."blueprintId", OLD."blueprintId");
  -- NULL: the blueprint itself is being deleted (cascade), which the exam's own delete governs.
  IF blueprint_status IS NOT NULL AND blueprint_status <> 'DRAFT' THEN
    RAISE EXCEPTION 'Sections of a % blueprint cannot be changed', blueprint_status USING ERRCODE = 'check_violation';
  END IF;
  RETURN COALESCE(NEW, OLD);
END $$;

CREATE TRIGGER "blueprint_sections_freeze" BEFORE INSERT OR UPDATE OR DELETE ON "blueprint_sections"
  FOR EACH ROW EXECUTE FUNCTION "blueprint_sections_freeze"();

REVOKE ALL ON FUNCTION "exam_blueprints_freeze"(), "blueprint_sections_freeze"() FROM PUBLIC, anon, authenticated;

ALTER TABLE "exam_blueprints" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "blueprint_sections" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE "exam_blueprints", "blueprint_sections" FROM anon, authenticated;
