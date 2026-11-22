DROP POLICY IF EXISTS "Anyone can read reports" ON public.reports;
CREATE POLICY "Anyone can read reports" ON public.reports FOR SELECT TO anon, authenticated USING (
  ticker ~ '^[A-Z][A-Z0-9.\-]{0,9}$' AND (
    (status = 'done' AND jsonb_typeof(report) = 'object' AND (report #>> '{meta,ticker}') = ticker AND (
      (report #>> '{meta,url}') ~ '^https://www[.]sec[.]gov/Archives/edgar/data/[0-9]+/'
      OR (ticker ~ '^GB[A-Z0-9]{8}$' AND (report #>> '{meta,source_type}') = 'uk-annual-report'
          AND (report #>> '{meta,url}') = 'https://find-and-update.company-information.service.gov.uk/company/' || substr(ticker, 3) || '/filing-history')
      OR (ticker ~ '^X-[A-Z0-9]{1,8}$' AND (report #>> '{meta,source_type}') = 'upload')
    ))
    OR (status IN ('running','error') AND report IS NULL AND (filing_url IS NULL OR filing_url ~ '^https://www[.]sec[.]gov/Archives/edgar/data/[0-9]+/'))
  )
);