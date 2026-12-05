-- CreateTable
CREATE TABLE "rate_limits" (
    "key" TEXT NOT NULL,
    "windowStart" TIMESTAMPTZ NOT NULL,
    "count" INTEGER NOT NULL,

    CONSTRAINT "rate_limits_pkey" PRIMARY KEY ("key","windowStart"),
    CONSTRAINT "rate_limits_count_check" CHECK ("count" > 0)
);

-- Same lockdown as every app table: only the server (table owner, via Prisma) reads it.
ALTER TABLE "rate_limits" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE "rate_limits" FROM anon, authenticated;
