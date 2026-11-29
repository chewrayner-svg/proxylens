import { createFileRoute } from '@tanstack/react-router';
import { Shell } from '@/components/pl/Shell';
import { GLOSSARY } from '@/lib/glossary';
export const Route = createFileRoute('/glossary')({
  head: () => ({ meta: [
    { title: 'Governance glossary — ProxyLens' },
    { name: 'description', content: 'Plain-English definitions of the governance terms used in ProxyLens reports.' },
    { name: 'description', content: 'Plain-English definitions of governance, shareholder voting and company filing terms.' },
    { property: 'og:title', content: 'Governance glossary — ProxyLens' },
    { property: 'og:description', content: 'Understand governance and voting terminology in ProxyLens reports.' },
    { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary' },
  ] }),
  component: GlossaryPage,
});
function GlossaryPage() { return <Shell><div className="mx-auto max-w-4xl px-4 py-12 sm:px-6"><h1 className="text-3xl font-semibold">Governance glossary</h1><dl className="mt-8 divide-y">{GLOSSARY.map(([term, definition]) => <div key={term} className="py-5"><dt className="font-semibold">{term}</dt><dd className="mt-2 text-muted-foreground">{definition}</dd></div>)}</dl></div></Shell>; }