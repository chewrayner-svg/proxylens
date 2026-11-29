import { useEffect, useMemo, useRef, useState } from "react";
import ForceGraph2D from "react-force-graph-2d";
import type { ForceGraphMethods, NodeObject } from "react-force-graph-2d";
import { Plus, Minus, Maximize2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Network } from "@/lib/network/types";
type MapNode = { id: string; name: string; kind: "person" | "company" | "org"; degree: number };
type MapLink = {
  source: string;
  target: string;
  conflict: boolean;
  label: string;
  verified: boolean;
  researchInterlock: boolean;
};
export default function RelationshipGraph({
  network,
  conflictEdges,
  highlight,
  onSelect,
  focus,
  pulseNodeIds = [],
}: {
  network: Network;
  conflictEdges: Set<string>;
  highlight: string[];
  onSelect: (id: string) => void;
  focus: string | null;
  pulseNodeIds?: string[];
}) {
  const host = useRef<HTMLDivElement>(null),
    graph = useRef<ForceGraphMethods<MapNode, MapLink> | undefined>(undefined);
  const [width, setWidth] = useState(800),
    [hover, setHover] = useState<string | null>(null);
  const [palette, setPalette] = useState<Record<string, string>>({});
  const [pulsing, setPulsing] = useState<Set<string>>(new Set());
  const seenPulse = useRef(new Set<string>());
  useEffect(() => {
    const fresh = pulseNodeIds.filter(id => !seenPulse.current.has(id));
    if (!fresh.length || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    fresh.forEach(id => seenPulse.current.add(id));
    setPulsing(new Set(fresh));
    const timer = setTimeout(() => setPulsing(new Set()), 2400);
    return () => clearTimeout(timer);
  }, [pulseNodeIds.join('|')]);
  const data = useMemo(() => {
    const degree = new Map<string, number>();
    for (const e of network.edges) {
      degree.set(e.source_id, (degree.get(e.source_id) ?? 0) + 1);
      degree.set(e.target_id, (degree.get(e.target_id) ?? 0) + 1);
    }
    const nodes: MapNode[] = [
      ...network.people.map((p) => ({ ...p, kind: "person" as const })),
      ...network.orgs.map((o) => ({
        ...o,
        kind: o.ticker ? ("company" as const) : ("org" as const),
      })),
    ]
      .filter((n) => degree.has(n.id))
      .map((n) => ({ ...n, degree: degree.get(n.id) ?? 0 }));
    const links: MapLink[] = network.edges.map((e) => ({
      source: e.source_id,
      target: e.target_id,
      conflict: conflictEdges.has(e.id),
      label: e.label,
      verified: e.verified,
      researchInterlock: e.id.startsWith('research:') && e.edge_type === 'affiliated_with',
    }));
    return { nodes, links };
  }, [network, conflictEdges]);
  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const resize = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect.width;
      if (w) setWidth(w);
    });
    resize.observe(el);
    const css = getComputedStyle(el);
    setPalette(
      Object.fromEntries(
        ["canvas", "person", "org", "company", "edge", "conflict", "interlock"].map((k) => [
          k,
          css.getPropertyValue("--map-" + k).trim(),
        ]),
      ),
    );
    return () => resize.disconnect();
  }, []);
  useEffect(() => {
    if (!focus) return;
    const node = data.nodes.find((n) => n.id === focus) as NodeObject<MapNode> | undefined;
    if (typeof node?.x === "number" && typeof node.y === "number") {
      graph.current?.centerAt(node.x, node.y, 700);
      graph.current?.zoom(2.3, 700);
    }
  }, [focus, data]);
  const selected = new Set(highlight);
  return (
    <div
      ref={host}
      className="relative w-full overflow-hidden"
      style={{ height: width < 640 ? 560 : 640 }}
      aria-label="Relationship graph"
    >
      {palette["canvas"] && (
        <ForceGraph2D<MapNode, MapLink>
          ref={graph}
          width={width}
          height={width < 640 ? 560 : 640}
          graphData={data}
          backgroundColor={palette["canvas"]}
          nodeLabel="name"
          linkLabel="label"
          cooldownTicks={130}
          d3AlphaDecay={0.018}
          d3VelocityDecay={0.35}
          enableNodeDrag
          enableZoomInteraction
          enablePanInteraction
          onEngineStop={() => {
            if (!focus) graph.current?.zoomToFit(600, 65);
          }}
          nodeCanvasObject={(n, ctx, scale) => {
            const x = n.x ?? 0,
              y = n.y ?? 0;
            const radius = (n.kind === "company" ? 8 : 3) + Math.sqrt(n.degree) * 0.8;
            ctx.beginPath();
            ctx.arc(x, y, radius, 0, 2 * Math.PI);
            ctx.fillStyle =
              palette[n.kind === "company" ? "company" : n.kind === "person" ? "person" : "org"] ??
              "";
            ctx.fill();
            if (selected.has(n.id) || hover === n.id || pulsing.has(n.id)) {
              ctx.strokeStyle = palette["conflict"] ?? "";
              ctx.lineWidth = 2 / scale;
              ctx.beginPath();
              ctx.arc(x, y, radius + (pulsing.has(n.id) ? 5 + Math.sin(Date.now() / 150) * 3 : 4) / scale, 0, 2 * Math.PI);
              ctx.stroke();
            }
            if (n.kind === "company" || scale > 1.8 || hover === n.id || selected.has(n.id)) {
              ctx.font = `${12 / scale}px Inter, sans-serif`;
              ctx.textAlign = "center";
              ctx.textBaseline = "top";
              ctx.fillStyle = palette["person"] ?? "";
              ctx.fillText(n.name, x, y + radius + 5 / scale);
            }
          }}
          nodePointerAreaPaint={(n, color, ctx) => {
            ctx.fillStyle = color;
            ctx.beginPath();
            ctx.arc(n.x ?? 0, n.y ?? 0, 12 + Math.sqrt(n.degree), 0, 2 * Math.PI);
            ctx.fill();
          }}
          linkColor={(l) => palette[l.researchInterlock ? 'interlock' : l.conflict ? "conflict" : "edge"] ?? ""}
          linkWidth={(l) => (l.conflict ? 2.2 : 0.65)}
          linkLineDash={(l) => (l.verified ? null : [3, 3])}
          onNodeClick={(n) => onSelect(n.id)}
          onNodeHover={(n) => setHover(n?.id ?? null)}
        />
      )}
      <div className="absolute bottom-5 right-5 flex gap-1 rounded-md border border-map-person/15 bg-map-canvas/90 p-1">
        <Button
          title="Zoom in"
          aria-label="Zoom in"
          variant="ghost"
          size="icon"
          onClick={() => graph.current?.zoom((graph.current?.zoom() ?? 1) * 1.3, 250)}
        >
          <Plus />
        </Button>
        <Button
          title="Zoom out"
          aria-label="Zoom out"
          variant="ghost"
          size="icon"
          onClick={() => graph.current?.zoom((graph.current?.zoom() ?? 1) / 1.3, 250)}
        >
          <Minus />
        </Button>
        <Button
          title="Fit map"
          aria-label="Fit map"
          variant="ghost"
          size="icon"
          onClick={() => graph.current?.zoomToFit(500, 60)}
        >
          <Maximize2 />
        </Button>
      </div>
      <div className="absolute bottom-5 left-5 flex flex-wrap gap-4 text-xs text-map-person/65">
        <span className="flex items-center gap-2">
          <i className="h-2 w-2 rounded-full bg-map-company" />
          Analysed company
        </span>
        <span className="flex items-center gap-2">
          <i className="h-2 w-2 rounded-full bg-map-person" />
          Person
        </span>
        <span className="flex items-center gap-2">
          <i className="h-2 w-2 rounded-full bg-map-org" />
          Organisation
        </span>
      </div>
    </div>
  );
}
