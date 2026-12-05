-- CreateEnum
CREATE TYPE "AppRole" AS ENUM ('ADMIN', 'REVIEWER');

-- CreateTable
CREATE TABLE "user_roles" (
    "userId" UUID NOT NULL,
    "role" "AppRole" NOT NULL,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "user_roles_pkey" PRIMARY KEY ("userId","role")
);


-- Only the server reads roles; the Data API must never reveal who the admins are.
ALTER TABLE "user_roles" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE "user_roles" FROM anon, authenticated;
