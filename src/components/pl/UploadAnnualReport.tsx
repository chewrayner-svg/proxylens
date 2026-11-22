import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { analyseUploadedReport } from "@/lib/public-sources.functions";

/** Fallback for companies with no SEC or Companies House source: analyse a public annual report the user supplies. */
export function UploadAnnualReport() {
  const [open, setOpen] = useState(false);
  const [company, setCompany] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const run = useServerFn(analyseUploadedReport);
  const nav = useNavigate();
  if (!open)
    return (
      <Button variant="outline" className="mt-4" onClick={() => setOpen(true)}>
        <Upload className="h-4 w-4" /> Upload the annual report
      </Button>
    );
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file || company.trim().length < 2) return setError("Add the company name and a PDF, DOCX or TXT annual report.");
    setError("");
    try {
      setBusy("Reading the file in your browser…");
      const { extractDocument } = await import("@/lib/private/documents-browser");
      const pages = await extractDocument(file);
      setBusy("Analysing with the public-company policy. This can take a few minutes…");
      const result = await run({ data: { company: company.trim(), pages } });
      if (result.status === "error") throw new Error(result.message);
      nav({ to: "/report/$ticker", params: { ticker: result.id } });
    } catch (err) {
      setError(err instanceof Error ? err.message : "The analysis failed. Please try again.");
    } finally {
      setBusy("");
    }
  };
  return (
    <form onSubmit={submit} className="mt-4 space-y-3 rounded-xl border p-4">
      <p className="text-sm text-muted-foreground">Upload a public annual report. It is analysed with the same public-company policy and published as a report anyone can read, labelled as user-uploaded.</p>
      <Input value={company} onChange={(e) => setCompany(e.target.value)} placeholder="Company name, e.g. Pershing Square Holdings" aria-label="Company name" />
      <Input type="file" accept=".pdf,.docx,.txt" aria-label="Annual report file" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
      <Button type="submit" disabled={!!busy}>{busy ? "Working…" : "Analyse annual report"}</Button>
      {busy && <p role="status" className="text-sm text-muted-foreground">{busy}</p>}
      {error && <p role="alert" className="text-sm text-bad">{error}</p>}
    </form>
  );
}
