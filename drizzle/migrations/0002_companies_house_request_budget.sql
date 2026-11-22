CREATE TABLE public.register_request_budget (id integer PRIMARY KEY DEFAULT 1, requested_at timestamptz[] NOT NULL DEFAULT '{}');
GRANT ALL ON public.register_request_budget TO service_role;
ALTER TABLE public.register_request_budget ENABLE ROW LEVEL SECURITY;
CREATE OR REPLACE FUNCTION public.claim_register_request() RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE recent timestamptz[];
BEGIN
PERFORM pg_advisory_xact_lock(74092026);
INSERT INTO public.register_request_budget(id) VALUES(1) ON CONFLICT DO NOTHING;
SELECT COALESCE(array_agg(t), '{}'::timestamptz[]) INTO recent FROM public.register_request_budget b, unnest(b.requested_at) t WHERE b.id=1 AND t > now() - interval '5 minutes';
IF cardinality(recent) >= 600 THEN RETURN false; END IF;
UPDATE public.register_request_budget SET requested_at=array_append(recent,now()) WHERE id=1;
RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.claim_register_request() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_register_request() TO service_role;