import { Children, cloneElement, isValidElement, useId, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { glossaryParts } from '@/lib/glossary';

function Term({ text, definition }: { text: string; definition: string }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  return <Popover open={open} onOpenChange={setOpen}>
    <PopoverTrigger asChild><Button type="button" variant="link" aria-describedby={id} onPointerEnter={e => { if (e.pointerType === 'mouse') setOpen(true); }} onPointerLeave={e => { if (e.pointerType === 'mouse') setOpen(false); }} className="glossary-term h-auto rounded-none border-b border-dotted border-current p-0 text-inherit [font:inherit] no-underline hover:no-underline">{text}</Button></PopoverTrigger>
    <span id={id} className="sr-only">{definition}</span>
    <PopoverContent onOpenAutoFocus={e => e.preventDefault()} className="text-sm">{definition}</PopoverContent>
  </Popover>;
}
/** Annotates native text, leaving links, controls, source quotes and custom components intact. */
export function GlossaryContent({ children, seen = new Set<string>() }: { children: ReactNode; seen?: Set<string> }) {
  const localSeen = new Set(seen);
  const walk = (nodes: ReactNode): ReactNode => Children.map(nodes, node => {
    if (typeof node === 'string') return glossaryParts(node, localSeen).map((part, i) => part.definition ? <Term key={i} text={part.text} definition={part.definition} /> : part.text);
    if (!isValidElement<{ children?: ReactNode }>(node) || typeof node.type !== 'string' || ['a','button','input','blockquote','select','svg'].includes(node.type)) return node;
    return cloneElement(node, {}, walk(node.props.children));
  });
  return <>{walk(children)}</>;
}