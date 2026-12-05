-- A PDF lives in storage; a link points elsewhere. Never both, never neither.
ALTER TABLE "resources" ADD CONSTRAINT "resources_kind_payload" CHECK (
  ("kind" = 'PDF' AND "storagePath" IS NOT NULL AND "url" IS NULL AND "sizeBytes" > 0)
  OR ("kind" = 'LINK' AND "url" IS NOT NULL AND "storagePath" IS NULL)
);
ALTER TABLE "resources" ADD CONSTRAINT "resources_title_not_blank" CHECK (length(btrim("title")) > 0);

-- Keep the table out of Supabase's public Data API (see 20261205064538_lock_down_data_api).
ALTER TABLE "resources" ENABLE ROW LEVEL SECURITY;
