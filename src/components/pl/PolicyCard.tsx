import { Switch } from "@/components/ui/switch";
import { useHousePolicy } from "@/lib/house-policy/context";
import { POLICY_RULE_IDS } from "@/lib/engine/policy";
import { cardState, toggleRules } from "@/lib/house-policy/toggle";

export function PolicyCard({ name, rule, className = "" }: { name: string; rule: string; className?: string }) {
  const { active, policies, save } = useHousePolicy();
  const ids = POLICY_RULE_IDS[name] ?? [];
  const state = cardState(active, ids);
  return (
    <div className={`rounded-lg bg-muted/50 p-4 transition-opacity ${state === "off" ? "opacity-50" : ""} ${className}`}>
      <div className="flex items-start justify-between gap-3">
        <dt className="font-medium">
          {name}
          {state === "off" && <span className="ml-2 text-xs font-normal text-muted-foreground">Off</span>}
          {state === "partial" && <span className="ml-2 text-xs font-normal text-muted-foreground">Partly on</span>}
        </dt>
        {ids.length > 0 && <Switch aria-label={`${name} on/off`} checked={state !== "off"} onCheckedChange={(v) => save(toggleRules(active, policies, ids, v))} />}
      </div>
      <dd className="mt-1 text-sm text-muted-foreground">{rule}</dd>
    </div>
  );
}

export function PolicyIntro() {
  const { setActive } = useHousePolicy();
  return (
    <p className="mb-3 text-sm text-muted-foreground">
      Switch a rule off to stop it affecting scores and vote guidance. Changes are saved in this browser as “My policy”.{" "}
      <button type="button" className="text-brand underline-offset-2 hover:underline" onClick={() => setActive("default")}>Reset to ProxyLens default</button>
    </p>
  );
}
