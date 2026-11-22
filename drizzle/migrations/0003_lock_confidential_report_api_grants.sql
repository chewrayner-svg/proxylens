REVOKE ALL ON public.document_reports FROM anon, authenticated;
REVOKE ALL ON public.register_request_budget FROM anon, authenticated;
GRANT ALL ON public.document_reports TO service_role;
GRANT ALL ON public.register_request_budget TO service_role;