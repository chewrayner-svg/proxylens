import { createFileRoute } from "@tanstack/react-router";
import { Shell } from "@/components/pl/Shell";

export const Route = createFileRoute("/privacy")({
  head: () => ({
    meta: [
      { title: "Privacy Policy — ProxyLens" },
      {
        name: "description",
        content:
          "How ProxyLens handles data: no accounts, no advertising trackers, and what little is processed.",
      },
      { property: "og:title", content: "Privacy Policy — ProxyLens" },
      { property: "og:description", content: "How ProxyLens handles data." },
      { property: "og:type", content: "article" },
      { name: "twitter:card", content: "summary" },
    ],
    links: [{ rel: "canonical", href: "/privacy" }],
  }),
  component: PrivacyPage,
});

const sections: { title: string; body: string[] }[] = [
  {
    title: "1. Summary",
    body: ["ProxyLens has no user accounts and does not ask for your personal information."],
  },
  {
    title: "2. What we process",
    body: [
      "The ticker or company searches you enter are stored together with the resulting public-company report, so that results can be reused by all users.",
      "Companies House scans are cached for seven days. Uploaded PDF, DOCX and TXT files are read in your browser; extracted text is sent to Anthropic (Claude) for analysis and is not retained by ProxyLens. Only the generated report, which includes cited excerpts, is kept under a random private link. Anyone with that link can read it; these reports are not publicly listed.",
      "Standard technical logs (such as IP address and browser type) may be kept by our hosting provider for security and reliability.",
    ],
  },
  {
    title: "3. Visitor analytics",
    body: [
      "This site uses Lovable's visitor analytics to understand how the site is used. It records the pages visited, where visitors came from, their country, browser, operating system and device type, how long they stay, how fast pages load, errors, and which buttons and links are clicked. This is recorded for every visitor.",
      "Lovable's analytics uses no cookies, stores nothing on your device, doesn't keep IP addresses and doesn't identify you. Detailed data is kept for 90 days and daily summaries for a year. Lovable collects this data for us. Lovable's privacy policy (https://lovable.dev/privacy) explains how it handles it.",
    ],
  },
  {
    title: "4. Data about people in filings",
    body: [
      "Reports include the names and roles of company directors and officers taken from public filings — SEC proxy statements and Companies House officer and persons-with-significant-control records.",
      "We process this information under legitimate interests (corporate transparency and investor analysis), only for governance analysis, and we don't build profiles of individuals beyond what the filing says. Individuals can contact us to raise concerns or request corrections.",
    ],
  },
  {
    title: "5. Third parties",
    body: [
      "We use Anthropic (Claude) to analyse public filings and the text extracted from documents you choose to upload. Uploaded text may contain confidential or personal information. ProxyLens does not store the uploaded file or extracted source text after analysis; Anthropic's own processing and retention terms apply.",
      "DeepSeek summarises public Companies House data and extracts relationships and shareholder election results from public SEC filings. This public text can include disclosed names and roles. No uploaded documents or private user information are sent to DeepSeek. Claude may perform these public tasks when DeepSeek is unavailable, the filing exceeds our input budget, or the response is invalid. Our hosting and database provider is Lovable Cloud.",
      "We don't sell data and we don't use advertising trackers.",
    ],
  },
  {
    title: "6. Cookies",
    body: [
      "ProxyLens uses only what is strictly necessary for the site to work, including a temporary browser-session marker that prevents repeated reloads after a failed page download. There are no advertising or analytics cookies — the visitor analytics described above runs without cookies.",
    ],
  },
  {
    title: "7. Retention",
    body: [
      "Public reports are kept until refreshed or deleted. Companies House reports are re-fetched after seven days when requested. Confidential document reports are retained under their private links until deleted, including the quoted excerpts needed to explain findings. The original uploaded file and extracted text are not retained by ProxyLens. Logs follow the hosting provider's retention.",
    ],
  },
  {
    title: "8. Your rights (UK GDPR)",
    body: [
      "You have the rights of access, correction, objection and erasure, and the right to complain to the Information Commissioner's Office (ico.org.uk).",
    ],
  },
  {
    title: "9. Contact",
    body: ["Contact: [add contact email]"],
  },
];

function PrivacyPage() {
  return (
    <Shell>
      <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
        <h1 className="text-3xl font-semibold tracking-tight">Privacy Policy</h1>
        <p className="mt-2 text-sm text-muted-foreground">Last updated: 22 November 2026</p>
        <div className="mt-8 space-y-8">
          {sections.map((s) => (
            <section key={s.title} className="animate-fade-up">
              <h2 className="text-xl font-semibold tracking-tight">{s.title}</h2>
              {s.body.map((p, i) => (
                <p key={i} className="mt-2 leading-relaxed text-muted-foreground">
                  {p}
                </p>
              ))}
            </section>
          ))}
        </div>
      </div>
    </Shell>
  );
}
