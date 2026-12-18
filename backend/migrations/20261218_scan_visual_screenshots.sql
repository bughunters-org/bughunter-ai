CREATE TABLE IF NOT EXISTS public.scan_screenshots (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    scan_id uuid NOT NULL REFERENCES public.scans(id) ON DELETE CASCADE,
    user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    page_url text NOT NULL,
    viewport text NOT NULL CHECK (viewport IN ('desktop', 'tablet', 'mobile')),
    object_path text NOT NULL UNIQUE,
    diff_object_path text UNIQUE,
    baseline_object_path text,
    baseline_scan_id uuid REFERENCES public.scans(id) ON DELETE SET NULL,
    changed_percent numeric(5, 2) CHECK (
        changed_percent IS NULL OR changed_percent BETWEEN 0 AND 100
    ),
    created_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (scan_id, page_url, viewport)
);

CREATE INDEX IF NOT EXISTS scan_screenshots_user_scan_idx
    ON public.scan_screenshots (user_id, scan_id);

ALTER TABLE public.scan_screenshots
    ADD COLUMN IF NOT EXISTS diff_object_path text UNIQUE,
    ADD COLUMN IF NOT EXISTS baseline_object_path text;

ALTER TABLE public.scan_screenshots ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own scan screenshots"
    ON public.scan_screenshots;
CREATE POLICY "Users can view own scan screenshots"
    ON public.scan_screenshots
    FOR SELECT
    TO authenticated
    USING (auth.uid() = user_id);

INSERT INTO storage.buckets (
    id,
    name,
    public,
    file_size_limit,
    allowed_mime_types
)
VALUES (
    'scan-screenshots',
    'scan-screenshots',
    false,
    4194304,
    ARRAY['image/png']
)
ON CONFLICT (id) DO UPDATE
SET public = false,
    file_size_limit = 4194304,
    allowed_mime_types = ARRAY['image/png'];

NOTIFY pgrst, 'reload schema';
