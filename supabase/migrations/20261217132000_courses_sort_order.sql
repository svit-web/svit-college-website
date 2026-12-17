-- Add sort_order to courses for deterministic ordering on /courses,
-- /admissions, /admissions/intake-fees, and /departments/[dept].
ALTER TABLE public.courses
  ADD COLUMN IF NOT EXISTS sort_order integer NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS idx_courses_sort_order
  ON public.courses (is_programme, degree_level, sort_order, name);

-- Seed initial ordering for top-level Programmes
UPDATE public.courses SET sort_order = CASE code
  WHEN 'engineering'     THEN 10
  WHEN 'architecture'    THEN 20
  WHEN 'interior-design' THEN 30
  WHEN 'bsc'             THEN 40
  WHEN 'bca'             THEN 50
  WHEN 'bba'             THEN 60
  WHEN 'bsc-nursing'     THEN 70
  WHEN 'me'              THEN 110
  WHEN 'mba'             THEN 120
  WHEN 'mca'             THEN 130
  WHEN 'diploma'         THEN 210
  WHEN 'gnm'             THEN 220
  ELSE sort_order
END
WHERE is_programme = true
  AND department_id IS NULL;

NOTIFY pgrst, 'reload schema';
