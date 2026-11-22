import { useState } from "react";
import { Scale, Sprout, ShieldCheck, SlidersHorizontal, ChevronDown, type LucideIcon } from "lucide-react";
import { useHousePolicy } from "@/lib/house-policy/context";
import { lensInfo, lensDifferences, type LensKind } from "@/lib/house-policy/lens";
import { PRESETS, type HousePolicy } from "@/lib/house-policy/policy";
import { evaluateReport } from "@/lib/house-policy/evaluate";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { Report } from "@/lib/report-types";

export const LENS_STYLE: Record<LensKind, { icon: LucideIcon; tint: string; border: string; text: string; dot: string }> = {
  balanced: { icon: Scale, tint: "bg-lens-balanced/10", border: "border-lens-balanced", text: "text-lens-balanced-fg", dot: "bg-lens-balanced" },
  founder: { icon: Sprout, tint: "bg-lens-founder/15", border: "border-lens-founder", text: "text-lens-founder-fg", dot: "bg-lens-founder" },
  strict: { icon: ShieldCheck, tint: "bg-lens-strict/10", border: "border-lens-strict", text: "text-lens-strict-fg", dot: "bg-lens-strict" },
  custom: { icon: SlidersHorizontal, tint: "bg-lens-custom/10", border: "border-lens-custom", text: "text-lens-custom-fg", dot: "bg-lens-custom" },
};

export function LensName({ policy, className = "" }: { policy: HousePolicy; className?: string }) {
  const l = lensInfo(policy), s = LENS_STYLE[l.kind], Icon = s.icon;
  return (
    <span className={`inline-flex min-w-0 items-center gap-1.5 font-medium ${s.text} ${className}`}>
      <Icon className="h-4 w-4 shrink-0" aria-hidden />
      <span className="truncate">{l.name}</span>
      {l.custom && <span className={`rounded-full border ${s.border} px-1.5 text-[10px] font-semibold uppercase leading-4`}>Custom</span>}
    </span>
  );
}

export function LensChip({ policy, label, className = "" }: { policy: HousePolicy; label?: string; className?: string }) {
  const s = LENS_STYLE[lensInfo(policy).kind];
  return (
    <span className={`inline-flex items-center gap-1 rounded-full border-l-4 ${s.border} ${s.tint} px-2 py-0.5 text-xs ${className}`}>
      <LensName policy={policy} className="text-xs" />{label && <span className="font-semibold text-foreground">{label}</span>}
    </span>
  );
}

export function LensSelect({ className = "", onPick }: { className?: string; onPick?: (p: HousePolicy) => void }) {
  const { policies, active, setActive } = useHousePolicy();
  const s = LENS_STYLE[lensInfo(active).kind];
  return (
    <Select value={active.id} onValueChange={(id) => { setActive(id); const p = policies.find((x) => x.id === id); if (p) onPick?.(p); }}>
      <SelectTrigger aria-label="Voting lens" className={`border-l-4 ${s.border} ${s.tint} bg-background text-foreground ${className}`}>
        <SelectValue><LensName policy={active} /></SelectValue>
      </SelectTrigger>
      <SelectContent className="max-w-[340px]">
        {policies.map((p) => {
          const l = lensInfo(p), ps = LENS_STYLE[l.kind];
          return (
            <SelectItem key={p.id} value={p.id} className={`my-0.5 border-l-4 ${ps.border} ${ps.tint}`}>
              <div className="py-0.5"><LensName policy={p} /><p className="mt-0.5 whitespace-normal text-xs text-muted-foreground">{l.description}</p></div>
            </SelectItem>
          );
        })}
      </SelectContent>
    </Select>
  );
}

export function LensBand({ source, baselineGrade, grade, changes, factsReady }: { source: Report; baselineGrade: string; grade: string; changes: string[]; factsReady: boolean }) {
  const { active } = useHousePolicy();
  const l = lensInfo(active), s = LENS_STYLE[l.kind];
  const [open, setOpen] = useState(false), [compare, setCompare] = useState(false);
  const diffs = lensDifferences(active);
  return (
    <section aria-label="Voting lens" className={`rounded-xl border border-l-4 ${s.border} ${s.tint} p-4 sm:p-5`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-1.5 text-sm">Viewing through: <LensName policy={active} /> <span className={`font-medium ${s.text}`}>lens</span></p>
          <p className="mt-1 text-sm text-muted-foreground">{l.description}</p>
        </div>
        <div className="flex items-center gap-2 text-sm"><span className="text-muted-foreground">Change lens</span><LensSelect className="w-[220px]" /></div>
      </div>
      <div className="mt-3 flex flex-wrap gap-4 text-sm">
        <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className={`inline-flex items-center gap-1 font-medium ${s.text} hover:underline`}>What's different?<ChevronDown className={`h-4 w-4 transition ${open ? "rotate-180" : ""}`} /></button>
        <button type="button" aria-expanded={compare} onClick={() => setCompare(!compare)} className={`inline-flex items-center gap-1 font-medium ${s.text} hover:underline`}>Compare lenses<ChevronDown className={`h-4 w-4 transition ${compare ? "rotate-180" : ""}`} /></button>
      </div>
      {open && (diffs.length ? <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">{diffs.map((d) => <li key={d}>{d}</li>)}</ul> : <p className="mt-2 text-sm text-muted-foreground">This is the Balanced lens; other lenses are described relative to it.</p>)}
      {compare && <div className="mt-3 flex flex-wrap gap-2">{PRESETS.map((p) => <LensChip key={p.id} policy={p} label={evaluateReport(source, p).score.grade} />)}</div>}
      {active.id !== "default" && factsReady && <p className={`mt-3 border-l-2 ${s.border} pl-3 text-sm ${s.text}`}>Grade {baselineGrade} → {grade} through this lens{changes.length ? ` because: ${changes.join("; ")}.` : "."}</p>}
    </section>
  );
}
