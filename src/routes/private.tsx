import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Search, Upload, FileText, Loader2, Building2, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Shell } from "@/components/pl/Shell";
import { searchCompanies, checkDocument } from "@/lib/private.functions";
import { SAMPLE_PAGES, SAMPLE_TITLE } from "@/lib/private/sample";
export const Route = createFileRoute("/private")({
  head: () => ({
    meta: [
      { title: "Private company governance — ProxyLens" },
      {
        name: "description",
        content:
          "Governance checks for angels and small funds using Companies House data or confidential documents.",
      },
      { property: "og:title", content: "Private companies — ProxyLens" },
      {
        property: "og:description",
        content: "Public-register checks and confidential document analysis.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: PrivatePage,
});
function PrivatePage() {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<
    { company_number: string; title: string; company_status: string }[]
  >([]);
  const [searching, setSearching] = useState(false);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState("");
  const [searched, setSearched] = useState(false);
  const search = useServerFn(searchCompanies),
    check = useServerFn(checkDocument),
    navigate = useNavigate();
  const runSearch = async (term = query) => {
    setSearching(true);
    setError("");
    try {
      setResults(await search({ data: { query: term } }));
      setSearched(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to search the register.");
    } finally {
      setSearching(false);
    }
  };
  const runDocument = async (pages: string[], title: string, sample: boolean) => {
    setChecking(true);
    setError("");
    try {
      const { id } = await check({ data: { pages, title, sample } });
      await navigate({ to: "/private/doc/$id", params: { id } });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to analyse the document.");
    } finally {
      setChecking(false);
    }
  };
  return (
    <Shell>
      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
        <p className="mb-3 flex items-center gap-2 text-sm font-medium text-brand">
          <Building2 className="h-5 w-5" />
          Private companies
        </p>
        <h1 className="max-w-3xl text-3xl font-semibold sm:text-4xl">
          Governance checks before you invest.
        </h1>
        <p className="mt-4 max-w-3xl text-muted-foreground">
          Due-diligence-grade governance checks for angels and small funds that can't afford a
          governance analyst.
        </p>
        <div className="mt-10 grid gap-10 lg:grid-cols-2">
          <section className="border-t pt-6">
            <h2 className="flex items-center gap-2 text-xl font-semibold">
              <Search className="h-5 w-5 text-brand" />
              Companies House scan
            </h2>
            <p className="mt-2 text-sm text-muted-foreground">UK companies · public register</p>
            <form
              className="mt-6 flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                void runSearch();
              }}
            >
              <input
                aria-label="Company name or number"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Company name or number"
                className="min-w-0 flex-1 rounded-lg border bg-card px-3 py-2"
                required
                minLength={2}
              />
              <Button disabled={searching} type="submit">
                {searching ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Search className="h-4 w-4" />
                )}
                Search
              </Button>
            </form>
            <div aria-label="Private company examples" className="mt-4 flex flex-wrap items-center gap-2 text-sm">
              <span className="text-muted-foreground">Try:</span>
              <Link to="/private/uk/$companyNumber" params={{ companyNumber: "12711328" }} className="rounded-full border px-3 py-1.5 hover:bg-muted">Gymshark Group</Link>
              <Button variant="outline" size="sm" className="rounded-full" disabled={searching} onClick={() => { setQuery("Wilko"); void runSearch("Wilko"); }}>Wilko</Button>
            </div>
            <div className="mt-5 divide-y">
              {results.map((r) => (
                <Link
                  key={r.company_number}
                  to="/private/uk/$companyNumber"
                  params={{ companyNumber: r.company_number }}
                  className="block py-4 hover:text-brand"
                >
                  <strong>{r.title}</strong>
                  <p className="text-xs text-muted-foreground">
                    {r.company_number} · {r.company_status}
                  </p>
                </Link>
              ))}
              {searched && !results.length && (
                <p className="py-4 text-sm text-muted-foreground">No companies found.</p>
              )}
            </div>
          </section>
          <section className="border-t pt-6">
            <h2 className="flex items-center gap-2 text-xl font-semibold">
              <ShieldCheck className="h-5 w-5 text-brand" />
              Data room document check
            </h2>
            <p className="mt-2 text-sm text-muted-foreground">
              Shareholders' agreements, articles, or board minutes
            </p>
            <p className="mt-5 rounded-lg border border-brand/20 bg-brand/5 p-4 text-sm">
              Your document is processed by Anthropic (Claude) to generate the report and is not
              stored. Don't upload documents you're not authorised to share.
            </p>
            <label className="mt-5 flex cursor-pointer items-center gap-3 rounded-lg border border-dashed bg-card p-6">
              <Upload className="h-5 w-5 text-brand" />
              <span className="text-sm font-medium">Choose PDF, DOCX or TXT · up to 20MB</span>
              <input
                type="file"
                accept=".pdf,.docx,.txt"
                aria-label="Upload confidential document"
                disabled={checking}
                className="sr-only"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  setChecking(true);
                  setError("");
                  try {
                    const { extractDocument } = await import("@/lib/private/documents-browser");
                    const pages = await extractDocument(file);
                    await runDocument(pages, file.name, false);
                  } catch (err) {
                    setError(err instanceof Error ? err.message : "Unable to read the document.");
                  } finally {
                    setChecking(false);
                    e.target.value = "";
                  }
                }}
              />
            </label>
            <Button
              className="mt-5"
              variant="outline"
              disabled={checking}
              onClick={() => void runDocument(SAMPLE_PAGES, SAMPLE_TITLE, true)}
            >
              {checking ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <FileText className="h-4 w-4" />
              )}
              Try with a sample
            </Button>
            <p className="mt-2 text-xs text-muted-foreground">Fictional sample for demonstration</p>
            {checking && (
              <p role="status" className="mt-4 text-sm text-brand">
                Reading the document, verifying citations, and scoring…
              </p>
            )}
          </section>
        </div>
        {error && (
          <p
            role="alert"
            className="mt-6 rounded-lg border border-bad/30 bg-bad/5 p-4 text-sm text-bad"
          >
            {error}
          </p>
        )}
      </div>
    </Shell>
  );
}
