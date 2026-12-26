"use client";
import { CircleCheck, TriangleAlert } from "lucide-react";
import { useEffect, useState } from "react";

interface Note { id: number; text: string; bad?: boolean; action?: { label: string; run: () => void } }
let push: ((n: Omit<Note, "id">) => void) | undefined;
export const toast = (text: string, o: { bad?: boolean; action?: Note["action"] } = {}) => push?.({ text, ...o });

export function Toaster() {
  const [notes, setNotes] = useState<Note[]>([]);
  useEffect(() => {
    let id = 0;
    push = (n) => {
      const note = { ...n, id: ++id };
      setNotes((all) => [...all.slice(-2), note]);
      setTimeout(() => setNotes((all) => all.filter((x) => x.id !== note.id)), n.action ? 8000 : 4500);
    };
    return () => { push = undefined; };
  }, []);
  return (
    <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-20 z-50 flex flex-col items-center gap-2 px-4 lg:bottom-6">
      {notes.map((n) => (
        <div key={n.id} className="animate-fade pointer-events-auto flex max-w-md items-center gap-3 rounded-[10px] bg-ink px-4 py-3 text-page shadow-lg">
          {n.bad ? <TriangleAlert size={18} aria-hidden className="shrink-0" /> : <CircleCheck size={18} aria-hidden className="shrink-0" />}
          <span>{n.text}</span>
          {n.action && <button className="font-semibold underline underline-offset-4" onClick={() => { n.action!.run(); setNotes((all) => all.filter((x) => x.id !== n.id)); }}>{n.action.label}</button>}
        </div>
      ))}
    </div>
  );
}
