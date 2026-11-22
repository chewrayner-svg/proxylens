CREATE TABLE public.private_reports (company_number text PRIMARY KEY, report jsonb NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT ON public.private_reports TO anon, authenticated;
GRANT ALL ON public.private_reports TO service_role;
ALTER TABLE public.private_reports ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Public company register reports" ON public.private_reports FOR SELECT TO anon, authenticated USING (true);
CREATE TABLE public.document_reports (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), report jsonb NOT NULL, created_at timestamptz NOT NULL DEFAULT now());
GRANT ALL ON public.document_reports TO service_role;
ALTER TABLE public.document_reports ENABLE ROW LEVEL SECURITY;
COMMENT ON TABLE public.document_reports IS 'No public Data API access. Server reads require possession of the exact random UUID capability link. Never enumerate.';
