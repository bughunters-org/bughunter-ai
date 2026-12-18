-- Store structured UI/visual finding metadata (viewport, bounding box, evidence, detection source)
-- without storing screenshot binaries or permanent screenshot URLs.

ALTER TABLE public.findings
    ADD COLUMN IF NOT EXISTS visual_metadata JSONB;
