import { createFileRoute } from "@tanstack/react-router";
import { MethodologyAndLens } from "@/components/pl/MethodologyAndLens";

export const Route = createFileRoute("/methodology")({
  head: () => ({
    meta: [
      { title: "Methodology & lens — ProxyLens" },
      { name: "description", content: "The published governance policy and scoring rules behind every ProxyLens report, and the lens you can set to apply your own rules." },
      { property: "og:title", content: "ProxyLens methodology & lens" },
      { property: "og:description", content: "Published governance policy, transparent scoring rules and your own adjustable lens." },
      { property: "og:type", content: "article" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: MethodologyAndLens,
});
