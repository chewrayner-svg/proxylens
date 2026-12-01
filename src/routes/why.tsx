import { createFileRoute, redirect } from "@tanstack/react-router";

// "Why ProxyLens" now lives on the About page.
export const Route = createFileRoute("/why")({
  beforeLoad: () => {
    throw redirect({ to: "/about", hash: "why" });
  },
});
