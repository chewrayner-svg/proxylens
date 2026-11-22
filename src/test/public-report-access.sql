-- Transactional regression: no test rows are retained.
BEGIN;
INSERT INTO public.private_reports (company_number, report) VALUES
  ('ZZ999991', '{"source":"companies-house","company_number":"ZZ999991"}'),
  ('ZZ999992', '{"source":"document","company_number":"ZZ999992"}'),
  ('ZZ999993', '{"source":"companies-house","company_number":"ZZ999994"}');
INSERT INTO public.reports (ticker, status, report, filing_url) VALUES
  ('ZZSECPUB', 'done', '{"meta":{"ticker":"ZZSECPUB","form":"DEF 14A","url":"https://www.sec.gov/Archives/edgar/data/1/report.htm"}}', NULL),
  ('ZZSECBAD', 'done', '{"meta":{"ticker":"OTHER","form":"DEF 14A","url":"https://www.sec.gov/Archives/edgar/data/1/report.htm"}}', NULL),
  ('ZZSECDOC', 'done', '{"source":"document","title":"Confidential fixture"}', NULL),
  ('ZZSECRUN', 'running', NULL, NULL),
  ('ZZSECERR', 'error', NULL, 'https://www.sec.gov/Archives/edgar/data/1/report.htm'),
  ('ZZSECURL', 'running', NULL, 'https://example.invalid/private'),
  ('ZZSECNUL', 'done', NULL, NULL);
DO $$
DECLARE test_role text; original_role text := current_user; affected integer;
BEGIN
  FOREACH test_role IN ARRAY ARRAY['anon', 'authenticated'] LOOP
    PERFORM set_config('role', test_role, true);
    IF (SELECT count(*) FROM public.private_reports WHERE company_number IN ('ZZ999991', 'ZZ999992', 'ZZ999993')) <> 1 THEN
      RAISE EXCEPTION 'Register source and identity restrictions failed for %', test_role;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.private_reports WHERE company_number = 'ZZ999991') THEN
      RAISE EXCEPTION 'Public register report was hidden for %', test_role;
    END IF;
    IF (SELECT count(*) FROM public.reports WHERE ticker IN ('ZZSECPUB', 'ZZSECBAD', 'ZZSECDOC', 'ZZSECRUN', 'ZZSECERR', 'ZZSECURL', 'ZZSECNUL')) <> 3 THEN
      RAISE EXCEPTION 'SEC report source, identity or progress restrictions failed for %', test_role;
    END IF;
    IF (SELECT count(*) FROM public.reports WHERE ticker IN ('ZZSECPUB', 'ZZSECRUN', 'ZZSECERR')) <> 3 THEN
      RAISE EXCEPTION 'Public reports or progress were hidden for %', test_role;
    END IF;
    BEGIN
      UPDATE public.reports SET message = 'Forbidden' WHERE ticker = 'ZZSECPUB';
      GET DIAGNOSTICS affected = ROW_COUNT;
      IF affected <> 0 THEN
        RAISE EXCEPTION 'Public report writes unexpectedly allowed for %', test_role;
      END IF;
    EXCEPTION WHEN insufficient_privilege THEN NULL;
    END;
    BEGIN
      UPDATE public.private_reports SET report = '{}' WHERE company_number = 'ZZ999991';
      GET DIAGNOSTICS affected = ROW_COUNT;
      IF affected <> 0 THEN
        RAISE EXCEPTION 'Register report writes unexpectedly allowed for %', test_role;
      END IF;
    EXCEPTION WHEN insufficient_privilege THEN NULL;
    END;
    PERFORM set_config('role', original_role, true);
  END LOOP;
END $$;
ROLLBACK;