CREATE TABLE public.sec_response_cache (
  url text PRIMARY KEY,
  payload jsonb NOT NULL,
  fetched_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT now() + interval '24 hours'
);
GRANT ALL ON public.sec_response_cache TO service_role;
ALTER TABLE public.sec_response_cache ENABLE ROW LEVEL SECURITY;
CREATE TABLE public.accounting_sec_budget (
  id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  next_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.accounting_sec_budget TO service_role;
ALTER TABLE public.accounting_sec_budget ENABLE ROW LEVEL SECURITY;
INSERT INTO public.accounting_sec_budget (id) VALUES (1);
CREATE FUNCTION public.reserve_accounting_sec_request() RETURNS timestamptz
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE slot timestamptz;
BEGIN
  SELECT greatest(next_at, clock_timestamp()) INTO slot FROM public.accounting_sec_budget WHERE id = 1 FOR UPDATE;
  UPDATE public.accounting_sec_budget SET next_at = slot + interval '130 milliseconds' WHERE id = 1;
  RETURN slot;
END;
$$;
REVOKE ALL ON FUNCTION public.reserve_accounting_sec_request() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reserve_accounting_sec_request() TO service_role;