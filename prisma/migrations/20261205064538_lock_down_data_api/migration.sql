-- Supabase grants anon/authenticated access to every new table in public by default.
-- Revoke that at the root so tables added by future migrations start locked.
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE ALL ON TABLES FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE ALL ON SEQUENCES FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE ALL ON FUNCTIONS FROM anon, authenticated;

-- Prisma's bookkeeping table predates the revoke above. It is absent in Prisma's shadow database, hence the guard.
DO $$
BEGIN
  IF to_regclass('public._prisma_migrations') IS NOT NULL THEN
    ALTER TABLE "_prisma_migrations" ENABLE ROW LEVEL SECURITY;
    REVOKE ALL ON TABLE "_prisma_migrations" FROM anon, authenticated;
  END IF;
END $$;
