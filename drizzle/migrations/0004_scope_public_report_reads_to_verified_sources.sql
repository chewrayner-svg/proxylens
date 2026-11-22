ALTER POLICY "Public company register reports" ON public.private_reports
USING (
  company_number ~ '^[A-Z0-9]{8}$'
  AND jsonb_typeof(report) = 'object'
  AND report ->> 'source' = 'companies-house'
  AND report ->> 'company_number' = company_number
);

ALTER POLICY "Anyone can read reports" ON public.reports
USING (
  ticker ~ '^[A-Z][A-Z0-9.\-]{0,9}$'
  AND (
    (
      status = 'done'
      AND jsonb_typeof(report) = 'object'
      AND report #>> '{meta,ticker}' = ticker
      AND report #>> '{meta,form}' = 'DEF 14A'
      AND report #>> '{meta,url}' ~ '^https://www[.]sec[.]gov/Archives/edgar/data/[0-9]+/'
    )
    OR (
      status IN ('running', 'error')
      AND report IS NULL
      AND (filing_url IS NULL OR filing_url ~ '^https://www[.]sec[.]gov/Archives/edgar/data/[0-9]+/')
    )
  )
);