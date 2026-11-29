import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getDocumentReport } from "@/lib/private.functions";
import { PrivateReportView } from "@/components/pl/PrivateReport";
import { Shell } from "@/components/pl/Shell";
export const Route = createFileRoute("/private_/doc/$id")({
  head: () => ({
    meta: [
      { title: "Private document report — ProxyLens" },
      { name: "description", content: "Confidential governance document assessment." },
      { property: "og:title", content: "Private document report — ProxyLens" },
      {
        property: "og:description",
        content: "Confidential governance assessment accessible by private link.",
      },
      { property: "og:type", content: "article" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex, nofollow, noarchive" },
      { name: "referrer", content: "no-referrer" },
    ],
  }),
  component: DocumentReport,
});
function DocumentReport() {
  const { id } = Route.useParams();
  const read = useServerFn(getDocumentReport);
  const query = useQuery({
    queryKey: ["private-document", id],
    queryFn: () => read({ data: { id } }),
    retry: false,
  });
  if (query.data) return <PrivateReportView report={query.data} capabilityId={id} />;
  return (
    <Shell>
      <div className="mx-auto max-w-xl px-4 py-20">
        <h1 className="text-2xl font-semibold">Private document report</h1>
        <p role="status" className="mt-4">
          {query.isError ? query.error.message : "Reading the private report…"}
        </p>
        <Link to="/private" className="mt-6 block text-brand">
          Back to private companies
        </Link>
      </div>
    </Shell>
  );
}
