-- CreateEnum
CREATE TYPE "ResourceKind" AS ENUM ('PDF', 'LINK');

-- CreateTable
CREATE TABLE "resources" (
    "id" UUID NOT NULL,
    "ownerId" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "kind" "ResourceKind" NOT NULL,
    "url" TEXT,
    "storagePath" TEXT,
    "sizeBytes" INTEGER,
    "topicId" UUID,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "resources_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "resources_storagePath_key" ON "resources"("storagePath");

-- CreateIndex
CREATE INDEX "resources_ownerId_createdAt_idx" ON "resources"("ownerId", "createdAt");

-- AddForeignKey
ALTER TABLE "resources" ADD CONSTRAINT "resources_topicId_fkey" FOREIGN KEY ("topicId") REFERENCES "topics"("id") ON DELETE SET NULL ON UPDATE CASCADE;
