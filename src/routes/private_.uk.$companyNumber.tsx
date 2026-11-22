import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Loader2, RotateCcw } from "lucide-react";
import { scanCompany } from "@/lib/private.functions";
import { PrivateReportView } from "@/components/pl/PrivateReport";
import { Shell } from "@/components/pl/Shell";
import { Button } from "@/components/ui/button";
export const Route = createFileRoute("/private_/uk/$companyNumber")({
  head: ({ params }) => ({
    meta: [
      { title: `UK company ${params.companyNumber} governance — ProxyLens` },
      {
        name: "description",
        content: "Deterministic Companies House governance checks and founder questions.",
      },
      { property: "og:title", content: `UK company ${params.companyNumber} — ProxyLens` },
      { property: "og:description", content: "Evidence-linked public-register governance checks." },
      { property: "og:type", content: "article" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: CompanyReport,
});
function CompanyReport() {
  const { companyNumber } = Route.useParams();
  const scan = useServerFn(scanCompany);
  const query = useQuery({
    queryKey: ["private-uk", companyNumber],
    queryFn: () => scan({ data: { number: companyNumber } }),
    retry: false,
    staleTime: 7 * 24 * 60 * 60 * 1000,
  });
  if (query.data) return <PrivateReportView report={query.data} />;
  return (
    <Shell>
      <div className="mx-auto max-w-xl px-4 py-20">
        <h1 className="text-2xl font-semibold">Companies House scan</h1>
        {query.isError ? (
          <>
            <p role="alert" className="mt-4 text-bad">
              {query.error.message}
            </p>
            <Button className="mt-5" onClick={() => void query.refetch()}>
              <RotateCcw className="h-4 w-4" />
              Try again
            </Button>
          </>
        ) : (
          <p role="status" className="mt-4 flex items-center gap-2">
            <Loader2 className="h-5 w-5 animate-spin text-brand" />
            Reading the register, checking directors, and preparing questions…
          </p>
        )}
        <Link to="/private" className="mt-5 block text-sm text-brand">
          Back to private companies
        </Link>
      </div>
    </Shell>
  );
}
