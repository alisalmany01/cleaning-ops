import { postMessage } from "@/app/shared/actions";
import { dateTime } from "@/lib/format";

type M = { id: string; body: string; internal: boolean; createdAt: Date; author: { name: string; role: string } };

export function MessageThread({ code, messages, path, staff, meId }: { code: string; messages: M[]; path: string; staff: boolean; meId?: string }) {
  return (
    <div className="grid gap-3">
      <ul className="grid gap-2">
        {messages.map((m) => (
          <li key={m.id} className={`rounded-xl p-3 text-sm ${m.internal ? "bg-amber-50 border border-amber-200" : m.author.role === "client" ? "bg-white border border-line" : "bg-blue-50"}`}>
            <div className="flex justify-between gap-2 text-xs text-mute mb-1">
              <span className="font-semibold text-ink">{m.author.name}{m.author.role === "client" ? " (client)" : m.author.role === "office" ? " (office)" : " (crew)"}{m.internal && " · staff only"}</span>
              <span>{dateTime(m.createdAt)}</span>
            </div>
            <p className="whitespace-pre-wrap">{m.body}</p>
          </li>
        ))}
        {messages.length === 0 && <li className="text-sm text-mute">No messages yet.</li>}
      </ul>
      <form action={postMessage} className="grid gap-2">
        <input type="hidden" name="code" value={code} />
        <input type="hidden" name="path" value={path} />
        <label className="sr-only" htmlFor={`msg-${code}`}>Message</label>
        <textarea id={`msg-${code}`} name="body" className="input min-h-20" placeholder={staff ? "Message the client or note for staff…" : "Message the office…"} required />
        <div className="flex justify-between items-center gap-2">
          {staff ? <label className="text-sm flex items-center gap-2"><input type="checkbox" name="internal" className="size-4" /> Staff only (client won&rsquo;t see it)</label> : <span />}
          <button className="btn-pri">Send</button>
        </div>
      </form>
      {meId && null}
    </div>
  );
}
