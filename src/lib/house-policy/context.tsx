import { useLocation } from '@tanstack/react-router';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { DEFAULT_POLICY, PRESETS, policySchema, decodePolicy, type HousePolicy } from './policy';
import { evaluateReport } from './evaluate';
import type { Report } from '../report-types';
const STORAGE_KEY = 'proxylens-house-policies-v1';
type State = { policies: HousePolicy[]; active: HousePolicy; setActive: (id:string)=>void; save: (p:HousePolicy)=>void; error: string | null };
const PolicyContext = createContext<State>({ policies:PRESETS, active:DEFAULT_POLICY, setActive:()=>{}, save:()=>{}, error:null });
export function PolicyProvider({ children }: { children:ReactNode }) {
  const location = useLocation();
  const [policies,setPolicies] = useState<HousePolicy[]>(PRESETS);
  const [activeId,setActiveId] = useState('default');
  const [ready,setReady] = useState(false);
  const [error,setError] = useState<string|null>(null);
  useEffect(()=>{
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) { const parsed: unknown = JSON.parse(stored); if (parsed && typeof parsed==='object' && 'policies' in parsed && Array.isArray(parsed.policies)) { const valid = parsed.policies.map(p=>policySchema.parse(p)); setPolicies([...PRESETS,...valid.filter(p=>!PRESETS.some(s=>s.id===p.id))]); if ('activeId' in parsed && typeof parsed.activeId==='string') setActiveId(parsed.activeId); } }
      const lens = new URL(window.location.href).searchParams.get('lens');
      if (lens && PRESETS.some(p => p.id === lens)) setActiveId(lens);
      const share = new URL(window.location.href).searchParams.get('policy');
      if (share) { const imported = decodePolicy(share); const p = { ...imported,id:`shared-${Date.now()}` }; setPolicies(prev=>[...prev,p]); setActiveId(p.id); const url = new URL(window.location.href); url.searchParams.delete('policy'); window.history.replaceState(window.history.state, '', url); }
    } catch { setError('A saved or shared policy could not be loaded. The default policy is available.'); }
    setReady(true);
  },[]);
  useEffect(()=>{ if (!ready) return; try { localStorage.setItem(STORAGE_KEY,JSON.stringify({ policies:policies.filter(p=>!PRESETS.some(s=>s.id===p.id)),activeId })); } catch { setError('Browser storage is unavailable. Export your policy to keep a copy.'); } },[policies,activeId,ready]);
  useEffect(() => {
    const lens = new URL(window.location.href).searchParams.get('lens');
    if (lens && PRESETS.some(p => p.id === lens)) setActiveId(lens);
  }, [location.href]);
  const active = policies.find(p=>p.id===activeId) ?? DEFAULT_POLICY;
  const save = (p:HousePolicy)=>{ const valid=policySchema.parse(p); setPolicies(prev=>[...prev.filter(s=>s.id!==valid.id),valid]); setActiveId(valid.id); };
  return <PolicyContext.Provider value={{ policies,active,setActive:setActiveId,save,error }}>{children}</PolicyContext.Provider>;
}
export const useHousePolicy = ()=>useContext(PolicyContext);
export function usePolicyReports(reports: Report[]) { const {active}=useHousePolicy(); return reports.map(r=>evaluateReport(r,active)); }
