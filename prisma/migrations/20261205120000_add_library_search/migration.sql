-- pgvector lives in Supabase's "extensions" schema, which is on the database search_path.
CREATE EXTENSION IF NOT EXISTS vector WITH SCHEMA extensions;

-- CreateEnum
CREATE TYPE "IndexStatus" AS ENUM ('PENDING', 'READY', 'FAILED');

-- AlterTable
ALTER TABLE "resources" ADD COLUMN     "indexNote" TEXT,
ADD COLUMN     "indexStatus" "IndexStatus";

-- PDFs uploaded before search existed wait for indexing; links are never indexed.
UPDATE "resources" SET "indexStatus" = 'PENDING' WHERE "kind" = 'PDF';
ALTER TABLE "resources" ADD CONSTRAINT "resources_index_status_pdf_only"
  CHECK (("kind" = 'PDF') = ("indexStatus" IS NOT NULL));

-- CreateTable
CREATE TABLE "resource_chunks" (
    "id" UUID NOT NULL,
    "resourceId" UUID NOT NULL,
    "ownerId" UUID NOT NULL,
    "position" INTEGER NOT NULL,
    "page" INTEGER NOT NULL,
    "content" TEXT NOT NULL,
    "embedding" vector(768) NOT NULL,

    CONSTRAINT "resource_chunks_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "resource_chunks_position_check" CHECK ("position" >= 0),
    CONSTRAINT "resource_chunks_page_check" CHECK ("page" >= 1),
    CONSTRAINT "resource_chunks_content_check" CHECK (length(btrim("content")) > 0)
);

-- No approximate (HNSW) index: searches filter by owner first and scan that user's chunks exactly,
-- which stays fast for a personal library. Revisit at roughly 100k chunks per user.

-- CreateIndex
CREATE INDEX "resource_chunks_ownerId_idx" ON "resource_chunks"("ownerId");

-- CreateIndex
CREATE UNIQUE INDEX "resource_chunks_resourceId_position_key" ON "resource_chunks"("resourceId", "position");

-- CreateIndex
CREATE UNIQUE INDEX "resources_id_ownerId_key" ON "resources"("id", "ownerId");

-- AddForeignKey
ALTER TABLE "resource_chunks" ADD CONSTRAINT "resource_chunks_resourceId_ownerId_fkey" FOREIGN KEY ("resourceId", "ownerId") REFERENCES "resources"("id", "ownerId") ON DELETE CASCADE ON UPDATE CASCADE;

-- Same lockdown as every app table: only the server (table owner, via Prisma) reads it.
ALTER TABLE "resource_chunks" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE "resource_chunks" FROM anon, authenticated;
