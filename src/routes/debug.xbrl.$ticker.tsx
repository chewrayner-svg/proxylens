import { createFileRoute } from '@tanstack/react-router';
import { queryOptions, useSuspenseQuery } from '@tanstack/react-query';
import { Shell } from '@/components/pl/Shell';
import { getAnnualFacts } from '@/lib/accounting.functions';
import { METRICS, isIsoDate } from '@/lib/accounting/xbrl';
import type { MetricName } from '@/lib/accounting/xbrl';

const options = (ticker: string, asOfDate?: string, years?: number) => queryOptions({
  queryKey: ['annual-xbrl', ticker, asOfDate ?? null, years ?? 5],
  queryFn: () => getAnnualFacts({ data: { ticker, ...(asOfDate ? { asOfDate } : {}), ...(years ? { years } : {}) } }),
  staleTime: 24 * 60 * 60 * 1000,
});
export const Route = createFileRoute('/debug/xbrl/$ticker')({
  validateSearch: (search: Record<string, unknown>): { asOfDate?: string; years?: number } => {
    const asOf = search['asOfDate'];
    const years = search['years'] === undefined ? undefined : Number(search['years']);
    if (asOf !== undefined && (typeof asOf !== 'string' || !isIsoDate(asOf))) throw new Error('Use a valid YYYY-MM-DD as-of date.');
    if (years !== undefined && (!Number.isInteger(years) || years < 1 || years > 30)) throw new Error('Years must be between 1 and 30.');
    return { ...(typeof asOf === 'string' ? { asOfDate: asOf } : {}), ...(years ? { years } : {}) };
  },
  loaderDeps: ({ search }) => search,
  loader: ({ params, deps, context }) => context.queryClient.ensureQueryData(options(params.ticker, deps.asOfDate, deps.years)),
  head: ({ params }) => ({ meta: [
    { title: `${params.ticker.toUpperCase()} annual XBRL facts | ProxyLens` },
    { name: 'description', content: `Original annual SEC accounting values and filing evidence for ${params.ticker.toUpperCase()}.` },
    { property: 'og:title', content: `${params.ticker.toUpperCase()} annual XBRL facts | ProxyLens` },
    { property: 'og:description', content: 'Point-in-time annual accounting data from SEC companyfacts, separate from governance grades.' },
    { property: 'og:type', content: 'article' }, { name: 'twitter:card', content: 'summary' },
    { name: 'robots', content: 'noindex, nofollow' },
  ] }),
  component: XbrlPage,
});
function XbrlPage() {
  const { ticker } = Route.useParams();
  const search = Route.useSearch();
  const { data } = useSuspenseQuery(options(ticker, search.asOfDate, search.years));
  return <Shell><div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
    <h1 className="text-3xl font-semibold">{ticker.toUpperCase()} annual accounting facts</h1>
    <p className="mt-2 text-muted-foreground">{data.company} · CIK {data.cik} · SIC {data.sic ?? 'Unavailable'}</p>
    <p className="mt-2 text-sm text-muted-foreground">{search.asOfDate ? `Filed on or before ${search.asOfDate}` : 'Earliest reported values'} · USD · Governance grade unchanged</p>
    {data.years.length === 0 && <p className="mt-8">Insufficient data</p>}
    {data.years.map(year => <section key={year.periodEnd} className="mt-10">
      <h2 className="text-xl font-semibold">FY{year.fy} · {year.periodEnd}</h2>
      <div className="mt-4 overflow-x-auto"><table className="w-full min-w-[850px] text-left text-sm">
        <thead className="border-b bg-muted"><tr>{['Metric', 'Value (USD)', 'Tag used', 'Filed', 'Form', 'Accession'].map(label => <th key={label} className="px-3 py-3 font-semibold">{label}</th>)}</tr></thead>
        <tbody>{(Object.keys(METRICS) as MetricName[]).map(name => {
          const metric = year.metrics[name];
          return <tr key={name} className="border-b align-top"><th className="px-3 py-3 font-medium">{name}</th>
            <td className="px-3 py-3 tabular-nums">{metric ? metric.value.toLocaleString('en-US') : 'Insufficient data'}{metric?.note && <div className="text-xs text-muted-foreground">{metric.note}</div>}</td>
            <td className="max-w-xs break-words px-3 py-3">{metric?.tag ?? 'N/A'}</td><td className="whitespace-nowrap px-3 py-3">{metric?.filed ?? 'N/A'}</td><td className="whitespace-nowrap px-3 py-3">{metric?.form ?? 'N/A'}</td>
            <td className="px-3 py-3">{(metric?.components ?? (metric ? [metric] : [])).map(part => <a key={part.tag} className="block text-primary underline" href={`https://www.sec.gov/Archives/edgar/data/${Number(data.cik)}/${part.accession.replace(/-/g, '')}/`} target="_blank" rel="noopener noreferrer">{part.accession}</a>)}</td></tr>;
        })}</tbody>
      </table></div>
    </section>)}
  </div></Shell>;
}