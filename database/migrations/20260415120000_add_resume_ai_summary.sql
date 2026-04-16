-- Plan 05: columns for AI candidate summary (resumes).
-- Chạy thủ công khi NODE_ENV=production (TypeORM synchronize tắt).
-- Cột dùng dấu ngoặc kép để khớp mặc định TypeORM với property camelCase.

ALTER TABLE resumes
  ADD COLUMN IF NOT EXISTS "aiSummary" text NULL;

ALTER TABLE resumes
  ADD COLUMN IF NOT EXISTS "aiSummaryLanguage" character varying(8) NULL;
