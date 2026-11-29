import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";

type Item = { quote: string; source: string; url: string; date: string; flag: string; type?: "x" | "news" };

// Display-only snapshot; never feeds scoring, grades, votes or the agent.
const DATA = {
  "gathered": "2026-11-29",
  "label": "Snapshot gathered 29 Nov 2026 · not verified · not used in the grade",
  "TSLA": [
    {
      "quote": "Should Tesla invest $5B into @xAI, assuming the valuation is set by several credible outside investors?",
      "source": "X · @elonmusk",
      "url": "https://x.com/elonmusk/status/1815907844434112999",
      "date": "2024-07-24",
      "flag": "$2bn xAI investment (related party)",
      "type": "x"
    },
    {
      "quote": "List of Elon Musk related party M&A: - Tesla acquisition of SolarCity - Merger of Twitter/X Corp. with xAI - Merger of X with SpaceX - Up next: merger of Tesla and SpaceX",
      "source": "X · @KDHabibi",
      "url": "https://x.com/KDHabibi/status/2111037292752048324",
      "date": "2026-10-16",
      "flag": "Related-party dealings across Musk companies",
      "type": "x"
    },
    {
      "quote": "Tesla disclosed in its Q4 2025 earnings report that it has invested $2 billion in xAI, Elon Musk’s private AI company.",
      "source": "Electrek",
      "url": "https://electrek.co/2026/01/28/tesla-invests-2-billion-in-elon-musk-xai-cash-furnace/",
      "date": "2026-01-28",
      "flag": "$2bn xAI investment (related party)",
      "type": "news"
    },
    {
      "quote": "A Tesla Inc. shareholder proposal for the board to authorize an investment in xAI wasn’t approved",
      "source": "Bloomberg",
      "url": "https://www.bloomberg.com/news/articles/2025-11-07/tesla-shareholders-didn-t-approve-authorizing-investment-in-xai",
      "date": "2025-11-07",
      "flag": "$2bn xAI investment (related party)",
      "type": "news"
    },
    {
      "quote": "Tesla just disclosed a $430 million related-party transaction that's raising eyebrows across corporate governance circles.",
      "source": "The Tech Buzz",
      "url": "https://www.techbuzz.ai/articles/tesla-sold-430m-in-megapacks-to-musk-s-xai-in-2025",
      "date": "2026-01-29",
      "flag": "~$430m Megapack sales to xAI (related party)",
      "type": "news"
    },
    {
      "quote": "Tesla disclosed over $573 million in 2025 revenue from Elon Musk’s xAI and SpaceX through battery and vehicle sales.",
      "source": "Analytics Insight",
      "url": "https://www.analyticsinsight.net/news/tesla-reports-573m-revenue-from-sales-to-elon-musks-xai-and-spacex",
      "date": "2026-05-01",
      "flag": "~$430m Megapack sales to xAI (related party)",
      "type": "news"
    },
    {
      "quote": "SpaceX reviewed his Tesla ties before determining he met Nasdaq independence standards.",
      "source": "Reuters via Yahoo Finance",
      "url": "https://finance.yahoo.com/markets/stocks/articles/factbox-ipo-bound-spacexs-board-110616776.html",
      "date": "2026-05-21",
      "flag": "Director Ehrenpreis on SpaceX's board",
      "type": "news"
    },
    {
      "quote": "Tesla’s board still classifies Ehrenpreis as independent.",
      "source": "Electrek",
      "url": "https://electrek.co/2026/10/19/tesla-tsla-proxy-annual-meeting-spacex-merger/",
      "date": "2026-10-19",
      "flag": "Director Ehrenpreis on SpaceX's board",
      "type": "news"
    }
  ],
  "X-KWEICHOW": [
    {
      "quote": "Chen Hua Takes Over as Moutai Group Chairman",
      "source": "X · @wheat1264802",
      "url": "https://x.com/wheat1264802/status/1982074816644719050",
      "date": "2025-10-25",
      "flag": "Chairman Chen Hua (state appointee, both sides of parent deal)",
      "type": "x"
    },
    {
      "quote": "At the first Chishui River Forum, Moutai Chairman Chen Hua emphasized that this river embodies culture, ecology, openness, and shared prosperity.",
      "source": "X · @MoutaiGlobal",
      "url": "https://x.com/MoutaiGlobal/status/1983536431781101932",
      "date": "2025-10-29",
      "flag": "Chairman Chen Hua (state appointee, both sides of parent deal)",
      "type": "x"
    },
    {
      "quote": "Kweichow Moutai has appointed Chen Hua, director of Guizhou province’s energy bureau,",
      "source": "Yicai Global",
      "url": "https://www.yicaiglobal.com/news/chinese-distiller-kweichow-moutai-names-guizhous-energy-bureau-director-as-fourth-chairman-in-five-years",
      "date": "2025-10-27",
      "flag": "Chairman Chen Hua (state appointee, both sides of parent deal)",
      "type": "news"
    },
    {
      "quote": "Since 2011, three former chairmen have faced investigation.",
      "source": "Yicai Global",
      "url": "https://www.yicaiglobal.com/news/chinese-distiller-kweichow-moutai-names-guizhous-energy-bureau-director-as-fourth-chairman-in-five-years",
      "date": "2025-10-27",
      "flag": "Chairman / state-owned parent control",
      "type": "news"
    },
    {
      "quote": "The parent group is also trying to sell directly to customers through the establishment of its own sales office,",
      "source": "Bloomberg via Macau Daily Times",
      "url": "https://macaudailytimes.com.mo/moutai-165-billion-distiller-changes-course-by-cutting-brands.html",
      "date": "2019-05-09",
      "flag": "Dealings with state-owned parent group",
      "type": "news"
    }
  ],
  "SMCI": [
    {
      "quote": "Ernst & Young, the auditor to troubled server maker Super Micro Computer, has resigned as the company’s registered public accounting firm",
      "source": "X · @business (Bloomberg)",
      "url": "https://x.com/business/status/1851614941406457943",
      "date": "2024-10-30",
      "flag": "Auditor (EY) resignation",
      "type": "x"
    },
    {
      "quote": "-Ernst & Young sent letter of resignation -begun process of identifying successor -SMCI doesn't currently expect any restatements -They disagree with EY’s decision to resign",
      "source": "X · @HammerstoneMar3",
      "url": "https://x.com/HammerstoneMar3/status/1851609764628754916",
      "date": "2024-10-30",
      "flag": "Auditor (EY) resignation",
      "type": "x"
    },
    {
      "quote": "$SMCI paid $983M to the CEO’s brothers’ companies—Ablecom and Compuware—over 3 years. These related-party deals weren’t clearly disclosed and raise serious conflict-of-interest concerns.",
      "source": "X · @1CoastalJournal",
      "url": "https://x.com/1CoastalJournal/status/1952852275573260694",
      "date": "2025-08-05",
      "flag": "Related-party dealings with Ablecom/Compuware (founder's family)",
      "type": "x"
    },
    {
      "quote": "Shout out to @theOrcaFin who had the goods on $SMCI and their incestuous corporate/family relationships with Ablecom and Cumpuware as early as May of this year!",
      "source": "X · @JG_Nuke",
      "url": "https://x.com/JG_Nuke/status/1829520600571740547",
      "date": "2024-08-30",
      "flag": "Related-party dealings with Ablecom/Compuware (founder's family)",
      "type": "x"
    }
  ]
} as unknown as { gathered: string; label: string } & Record<string, Item[] | string>;

function fmt(d: string) {
  return new Date(`${d}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}

export function PublicChatter({ ticker }: { ticker: string }) {
  const [open, setOpen] = useState(false);
  const key = Object.keys(DATA).find((k) => k !== "gathered" && k !== "label" && k.toUpperCase() === ticker.toUpperCase() && Array.isArray(DATA[k]));
  if (!key) return null;
  const items = [...(DATA[key] as Item[])].sort((a, b) => a.flag.localeCompare(b.flag) || a.date.localeCompare(b.date));
  return (
    <Card className="p-4 sm:p-5">
      <Collapsible open={open} onOpenChange={setOpen}>
        <CollapsibleTrigger className="flex w-full items-center justify-between gap-3 text-left">
          <span className="flex min-w-0 items-center gap-2">
            <span className="font-semibold">Public chatter (snapshot)</span>
            <Badge variant="secondary" className="shrink-0">{items.length} items</Badge>
          </span>
          <ChevronDown className={`h-4 w-4 shrink-0 transition-transform ${open ? "rotate-180" : ""}`} />
        </CollapsibleTrigger>
        <p className="mt-1 text-xs text-muted-foreground">{DATA.label}</p>
        <CollapsibleContent className="mt-4 space-y-3">
          {items.map((it, i) => (
            <div key={i} className="rounded-md border bg-background p-3">
              <p className="text-sm italic">“{it.quote}”</p>
              <a href={it.url} target="_blank" rel="noopener noreferrer" className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted-foreground hover:text-foreground">
                <Badge variant="secondary" className="px-1.5 py-0 text-[10px] font-medium">{it.type === "x" ? "X" : "News"}</Badge>
                <span>{it.source}</span><span>·</span><span>{fmt(it.date)}</span>
                <Badge variant="outline" className="font-normal">{it.flag}</Badge>
              </a>
            </div>
          ))}
        </CollapsibleContent>
      </Collapsible>
    </Card>
  );
}
