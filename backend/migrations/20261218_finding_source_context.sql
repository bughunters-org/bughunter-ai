CREATE TABLE IF NOT EXISTS public.scan_source_files (
    scan_id uuid NOT NULL REFERENCES public.scans(id) ON DELETE CASCADE,
    user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    source_url text NOT NULL,
    source_path text NOT NULL,
    source_content text NOT NULL,
    content_bytes integer NOT NULL CHECK (content_bytes BETWEEN 1 AND 131072),
    created_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (scan_id, source_url)
);

CREATE INDEX IF NOT EXISTS scan_source_files_user_scan_idx
    ON public.scan_source_files (user_id, scan_id);

ALTER TABLE public.scan_source_files ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.repairs
    ADD COLUMN IF NOT EXISTS source_context_available boolean NOT NULL DEFAULT false;
