import { photoUrl } from "@/lib/storage";
import { dateTime } from "@/lib/format";
import { Badge } from "./ui";

type P = { id: string; path: string; caption: string | null; takenAt: Date; qcResult: string | null; stage: string; takenBy?: { name: string } | null };

export function PhotoGrid({ photos, empty = "No photos yet." }: { photos: P[]; empty?: string }) {
  if (!photos.length) return <p className="text-sm text-mute">{empty}</p>;
  return (
    <ul className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
      {photos.map((p) => (
        <li key={p.id} className="bg-white border border-line rounded-xl overflow-hidden">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={photoUrl(p.path)} alt={p.caption ?? "Job photo"} className="w-full aspect-[4/3] object-cover bg-panel" loading="lazy" />
          <div className="p-2 text-xs grid gap-1">
            <span className="font-semibold">{p.caption ?? p.stage}</span>
            <span className="text-mute">{dateTime(p.takenAt)}{p.takenBy ? ` · ${p.takenBy.name}` : ""}</span>
            {p.qcResult && <span>{p.qcResult === "pass" ? <Badge tone="ok">AI pass</Badge> : <Badge tone="bad">Cleaning still required</Badge>}</span>}
          </div>
        </li>
      ))}
    </ul>
  );
}
