CREATE TABLE public.report_investigations (
 id text PRIMARY KEY,
 ticker text NOT NULL,
 report_url text NOT NULL,
 parent_id text REFERENCES public.report_investigations(id),
 depth integer NOT NULL CHECK (depth BETWEEN 1 AND 2),
 title text NOT NULL,
 seed jsonb NOT NULL,
 status text NOT NULL DEFAULT 'running',
 result jsonb,
 error text,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.report_investigations TO anon, authenticated;
GRANT ALL ON public.report_investigations TO service_role;
ALTER TABLE public.report_investigations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Read public SEC investigations" ON public.report_investigations FOR SELECT TO anon, authenticated USING (
 ticker ~ '^[A-Z][A-Z0-9.\-]{0,9}$' AND report_url ~ '^https://www[.]sec[.]gov/Archives/edgar/data/[0-9]+/' AND status IN ('done','error')
);
CREATE INDEX report_investigations_report ON public.report_investigations(ticker, report_url);
CREATE FUNCTION public.claim_report_investigation(p_id text, p_ticker text, p_report_url text, p_parent_id text, p_title text, p_seed jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE existing public.report_investigations; parent public.report_investigations; next_depth integer := 1;
BEGIN
 PERFORM pg_advisory_xact_lock(hashtextextended(p_ticker || p_report_url, 0));
 SELECT * INTO existing FROM public.report_investigations WHERE id = p_id;
 IF FOUND THEN RETURN jsonb_build_object('status','cached','row',to_jsonb(existing)); END IF;
 IF p_ticker !~ '^[A-Z][A-Z0-9.\-]{0,9}$' OR p_report_url !~ '^https://www[.]sec[.]gov/Archives/edgar/data/[0-9]+/' THEN RAISE EXCEPTION 'Public SEC reports only'; END IF;
 IF p_parent_id IS NOT NULL THEN
  SELECT * INTO parent FROM public.report_investigations WHERE id = p_parent_id AND ticker = p_ticker AND report_url = p_report_url AND status = 'done';
  IF NOT FOUND THEN RAISE EXCEPTION 'Parent investigation is not complete'; END IF;
  next_depth := parent.depth + 1;
 END IF;
 IF next_depth > 2 OR (SELECT count(*) FROM public.report_investigations WHERE ticker = p_ticker AND report_url = p_report_url) >= 5 THEN RETURN jsonb_build_object('status','limit'); END IF;
 INSERT INTO public.report_investigations(id,ticker,report_url,parent_id,depth,title,seed) VALUES(p_id,p_ticker,p_report_url,p_parent_id,next_depth,p_title,p_seed) RETURNING * INTO existing;
 RETURN jsonb_build_object('status','claimed','row',to_jsonb(existing));
END;
$$;
REVOKE ALL ON FUNCTION public.claim_report_investigation(text,text,text,text,text,jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_report_investigation(text,text,text,text,text,jsonb) TO service_role;