/* Accounting checks on SEC data, loaded when the reader opens the section. Never part of the governance grade. */
import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Fold } from "@/components/pl/ReportLayout";
import { getAccountingAssessment } from "@/lib/accounting.functions";
import type { AccountingAssessment, AccountingLevel } from "@/lib/accounting/assess";
import type { AccountingCheck, CheckStatus } from "@/lib/accounting/metrics";
import { formatDate } from "@/lib/reports";

const LEVEL: Record<AccountingLevel, { label: string; className: string }> = {
  elevated: { label: "Elevated", className: "bg-bad/10 text-bad" },
  watch: { label: "Watch", className: "bg-warn/15 text-grade-d" },
  clear: { label: "No warnings", className: "bg-good/10 text-good" },
  not_assessed: { label: "Not assessed", className: "bg-muted text-muted-foreground" },
};
const STATUS: Record<CheckStatus, { label: string; className: string }> = {
  flagged: { label: "Warning", className: "bg-warn/15 text-grade-d" },
  clear: { label: "Clear", className: "bg-good/10 text-good" },
  unavailable: { label: "No data", className: "bg-muted text-muted-foreground" },
  not_applicable: { label: "N/A", className: "bg-muted text-muted-foreground" },
};
const pill = "rounded-md px-2 py-0.5 text-center text-[11px] font-medium";

function badge(check: AccountingCheck) {
  if (check.status !== "flagged") return STATUS[check.status];
  if (check.severity === "high") return { label: "Severe", className: "bg-bad/10 text-bad" };
  return check.severity === "low" ? { ...STATUS.unavailable, label: "Note" } : STATUS.flagged;
}

function CheckRow({ check, cik }: { check: AccountingCheck; cik: string }) {
  const { label, className } = badge(check);
  return (
    <li className="grid grid-cols-[76px_minmax(0,1fr)] items-baseline gap-3 border-b py-3.5">
      <span className={`${pill} ${className}`}>{label}</span>
      <div className="min-w-0 space-y-1">
        <p className="font-medium">{check.label}</p>
        <p className="text-sm">{check.detail}</p>
        <p className="text-xs text-muted-foreground">{check.rule}</p>
        {check.evidence.length > 0 && (
          <p className="flex flex-wrap gap-x-3 gap-y-1 text-xs">
            {check.evidence.map((e) => (
              <a
                key={e.accession}
                href={`https://www.sec.gov/Archives/edgar/data/${Number(cik)}/${e.accession.replace(/-/g, "")}/${e.document ?? ""}`}
                target="_blank"
                rel="noreferrer"
                className="text-brand hover:underline"
              >
                {e.label}
              </a>
            ))}
          </p>
        )}
      </div>
    </li>
  );
}

export function AccountingChecks({ data }: { data: AccountingAssessment }) {
  const level = LEVEL[data.level];
  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <p className="flex flex-wrap items-center gap-2 text-sm">
          <span className={`${pill} ${level.className}`}>{level.label}</span>
          {data.raised} of {data.completed} completed checks raised a warning
          {data.fiscalYearEnd && ` · year ending ${formatDate(data.fiscalYearEnd)}`}
        </p>
        <p className="text-sm text-muted-foreground">
          Separate from the governance grade and never changes it. Elevated means one severe warning
          or at least three others. A warning is a reason to read the filing, not evidence of
          wrongdoing.{" "}
          <Link to="/about" hash="accounting-backtest" className="text-brand hover:underline">
            How these checks did on past companies
          </Link>
          .
        </p>
      </div>
      {(["numbers", "filings"] as const).map((group) => (
        <div key={group}>
          <h3 className="border-b pb-2 text-sm font-semibold">
            {group === "numbers" ? "Reported numbers" : "SEC filings, last 24 months"}
          </h3>
          <ul>
            {data.checks
              .filter((c) => c.group === group)
              .map((c) => (
                <CheckRow key={c.id} check={c} cik={data.cik} />
              ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

export function AccountingFold({ ticker }: { ticker: string }) {
  const [opened, setOpened] = useState(false);
  const load = useServerFn(getAccountingAssessment);
  const { data, isError, isFetching, refetch } = useQuery({
    queryKey: ["accounting", ticker],
    queryFn: () => load({ data: { ticker } }),
    enabled: opened,
    staleTime: 60 * 60 * 1000,
    retry: false,
  });
  return (
    <Fold
      id="accounting"
      title="Accounting checks"
      meta={data ? LEVEL[data.level].label : "SEC data · not graded"}
      onOpen={() => setOpened(true)}
    >
      {data ? (
        <AccountingChecks data={data} />
      ) : isError && !isFetching ? (
        <div className="space-y-3 text-sm">
          <p role="alert">The SEC accounting data could not be loaded.</p>
          <Button variant="outline" size="sm" onClick={() => void refetch()}>
            Try again
          </Button>
        </div>
      ) : (
        <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
          {opened && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
          {opened
            ? "Reading SEC filings…"
            : "Open this section on screen to load the checks before printing."}
        </p>
      )}
    </Fold>
  );
}
