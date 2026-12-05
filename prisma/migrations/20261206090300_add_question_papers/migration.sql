-- CreateTable
CREATE TABLE "question_papers" (
    "id" UUID NOT NULL,
    "examId" UUID,
    "title" TEXT NOT NULL,
    "year" INTEGER NOT NULL,
    "sourceUrl" TEXT,
    "sourceNote" TEXT,
    "license" "ContentLicense" NOT NULL DEFAULT 'UNKNOWN',
    "durationMinutes" INTEGER,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "question_papers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "question_paper_items" (
    "paperId" UUID NOT NULL,
    "questionId" UUID NOT NULL,
    "position" INTEGER NOT NULL,

    CONSTRAINT "question_paper_items_pkey" PRIMARY KEY ("paperId","position")
);

-- CreateIndex
CREATE UNIQUE INDEX "question_papers_title_year_key" ON "question_papers"("title", "year");

-- CreateIndex
CREATE INDEX "question_paper_items_questionId_idx" ON "question_paper_items"("questionId");

-- CreateIndex
CREATE UNIQUE INDEX "question_paper_items_paperId_questionId_key" ON "question_paper_items"("paperId", "questionId");

-- AddForeignKey
ALTER TABLE "question_papers" ADD CONSTRAINT "question_papers_examId_fkey" FOREIGN KEY ("examId") REFERENCES "exams"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "question_paper_items" ADD CONSTRAINT "question_paper_items_paperId_fkey" FOREIGN KEY ("paperId") REFERENCES "question_papers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "question_paper_items" ADD CONSTRAINT "question_paper_items_questionId_fkey" FOREIGN KEY ("questionId") REFERENCES "questions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


ALTER TABLE "question_papers"
  ADD CONSTRAINT "question_papers_values_check" CHECK (
    length(btrim("title")) > 0 AND "year" BETWEEN 1950 AND 2100
    AND ("durationMinutes" IS NULL OR "durationMinutes" > 0)
    AND ("sourceUrl" IS NULL OR "sourceUrl" ~ '^https?://')
  );
ALTER TABLE "question_paper_items" ADD CONSTRAINT "question_paper_items_position_check" CHECK ("position" >= 0);

ALTER TABLE "question_papers" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "question_paper_items" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE "question_papers", "question_paper_items" FROM anon, authenticated;
