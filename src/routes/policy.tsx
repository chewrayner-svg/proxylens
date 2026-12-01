import { createFileRoute } from '@tanstack/react-router';
import { MethodologyAndLens } from '@/components/pl/MethodologyAndLens';
export const Route = createFileRoute('/policy')({
  head:()=>({ meta:[{title:'Methodology & lens — ProxyLens'},{name:'description',content:'Custom governance thresholds and scoring rules for your investment policy.'},{property:'og:title',content:'Methodology & lens — ProxyLens'},{property:'og:description',content:'Transparent house policies applied to verified filing evidence.'},{property:'og:type',content:'website'},{name:'twitter:card',content:'summary'}] }),
  validateSearch:(search:Record<string,unknown>):{policy?:string}=>typeof search['policy']==='string'?{policy:search['policy']}:{},
  component:()=> <MethodologyAndLens />,
});
