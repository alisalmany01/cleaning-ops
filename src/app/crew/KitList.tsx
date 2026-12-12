"use client";
import { useOptimistic, startTransition } from "react";
import { toggleKit } from "./actions";

export function KitList({ items }: { items: { id: string; name: string; qty: string; packed: boolean }[] }) {
  const [list, set] = useOptimistic(items, (s, { id, packed }: { id: string; packed: boolean }) => s.map((i) => (i.id === id ? { ...i, packed } : i)));
  return (
    <ul className="grid gap-1">
      <li className="text-xs text-mute">{list.filter((i) => i.packed).length} of {list.length} packed</li>
      {list.map((i) => (
        <li key={i.id}>
          <label className="flex items-center gap-3 min-h-11 text-sm">
            <input type="checkbox" className="size-5 accent-brand" checked={i.packed} onChange={(e) => { const packed = e.target.checked; startTransition(async () => { set({ id: i.id, packed }); await toggleKit(i.id, packed); }); }} />
            <span className={`flex-1 ${i.packed ? "line-through text-mute" : ""}`}>{i.name}</span><span className="text-mute">{i.qty}</span>
          </label>
        </li>
      ))}
    </ul>
  );
}
