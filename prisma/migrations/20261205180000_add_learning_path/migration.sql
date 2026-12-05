-- CreateTable
CREATE TABLE "topic_lessons" (
    "topicId" UUID NOT NULL,
    "content" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "topic_lessons_pkey" PRIMARY KEY ("topicId")
);

-- CreateTable
CREATE TABLE "topic_web_searches" (
    "topicId" UUID NOT NULL,
    "summary" TEXT NOT NULL,
    "links" JSONB NOT NULL,
    "suggestionsHtml" TEXT,
    "fetchedAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "topic_web_searches_pkey" PRIMARY KEY ("topicId")
);

-- CreateTable
CREATE TABLE "topic_progress" (
    "userId" UUID NOT NULL,
    "topicId" UUID NOT NULL,
    "completedAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "topic_progress_pkey" PRIMARY KEY ("userId","topicId")
);

-- AddForeignKey
ALTER TABLE "topic_lessons" ADD CONSTRAINT "topic_lessons_topicId_fkey" FOREIGN KEY ("topicId") REFERENCES "topics"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "topic_web_searches" ADD CONSTRAINT "topic_web_searches_topicId_fkey" FOREIGN KEY ("topicId") REFERENCES "topics"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "topic_progress" ADD CONSTRAINT "topic_progress_topicId_fkey" FOREIGN KEY ("topicId") REFERENCES "topics"("id") ON DELETE CASCADE ON UPDATE CASCADE;


ALTER TABLE "topic_lessons" ADD CONSTRAINT "topic_lessons_content_check" CHECK (length(btrim("content")) > 0);
ALTER TABLE "topic_web_searches" ADD CONSTRAINT "topic_web_searches_links_check" CHECK (jsonb_typeof("links") = 'array');

-- Same lockdown as every app table: only the server (table owner, via Prisma) reads them.
ALTER TABLE "topic_lessons" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "topic_web_searches" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "topic_progress" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE "topic_lessons", "topic_web_searches", "topic_progress" FROM anon, authenticated;
