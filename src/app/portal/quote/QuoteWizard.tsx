"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { flushSync, useFormStatus } from "react-dom";
import { quote, PRICING, CITIES, ROOM_KINDS, withHst, type RoomKey, type Phase, type Condition } from "@/lib/pricing";
import { money } from "@/lib/format";
import { PhotoInput } from "@/components/PhotoInput";
import { requestQuote } from "../actions";
import { RequestProgress } from "./RequestProgress";

const STEPS = [
  { name: "Property", title: "Tell us about the property", hint: "Pick the type of clean and tell us where it is. Only the street address is required." },
  { name: "Size and rooms", title: "How big is it?", hint: "We filled in typical numbers. Change anything that is different. Your best guess is fine." },
  { name: "Condition and photos", title: "What shape is it in?", hint: "Choose the condition and any add-ons, then add photos if you have them." },
  { name: "Date", title: "When should we come?", hint: "Pick the day and arrival time you prefer." },
  { name: "Review", title: "Check and send", hint: "Make sure everything looks right. Nothing is sent until you press Send request." },
];
const STEP_NAMES = STEPS.map((s) => s.name);
const ARRIVALS = ["8:00 to 10:00 AM", "10:00 AM to 12:00 PM", "1:00 to 3:00 PM", "6:00 to 8:00 PM (after hours)"];
const ymd = (d: Date) => d.toISOString().slice(0, 10);

function Submit() {
  const { pending } = useFormStatus();
  return <button className="btn-hv" disabled={pending}>{pending ? "Sending and scanning photos…" : "Send request"}</button>;
}

type Field = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

export function QuoteWizard({ video }: { video: boolean }) {
  const [step, setStep] = useState(0);
  const [reached, setReached] = useState(0); // furthest step opened so far
  const form = useRef<HTMLFormElement>(null);
  const top = useRef<HTMLSpanElement>(null);
  const [sector, setSector] = useState<"residential" | "commercial">("residential");
  const [phase, setPhase] = useState<Phase>("final");
  const [condition, setCondition] = useState<Condition>("standard");
  const [city, setCity] = useState("Toronto");
  const [sqft, setSqft] = useState(2400);
  const [floors, setFloors] = useState(2);
  const [windows, setWindows] = useState(20);
  const [rooms, setRooms] = useState<Record<RoomKey, number>>({ bed: 3, bath: 2, powder: 1, kitchen: 1, living: 2, common: 1 });
  const [extras, setExtras] = useState<string[]>(["stickers", "vents"]);
  const [elevator, setElevator] = useState(false);
  const [afterHours, setAfterHours] = useState(false);
  const [date, setDate] = useState(ymd(new Date(Date.now() + 9 * 864e5)));
  const [files, setFiles] = useState<File[]>([]);
  const [address, setAddress] = useState("");
  const [arrival, setArrival] = useState(ARRIVALS[0]);

  const q = useMemo(() => quote({ sector, phase, condition, sqft, rooms, windows, extras, elevator, afterHours, city, date: new Date(`${date}T12:00`) }), [sector, phase, condition, sqft, rooms, windows, extras, elevator, afterHours, city, date]);
  const dep = Math.round(withHst(q.mid) * PRICING.deposit);
  const comm = sector === "commercial";
  // After sending, start the job page at the top so the "Request sent" message is visible
  const sent = useRef(false);
  useEffect(() => () => { if (sent.current) window.scrollTo(0, 0); }, []);
  const show = (i: number) => (step === i ? "" : "hidden");
  const section = (i: number) => form.current?.querySelector<HTMLElement>(`[data-step="${i}"]`);

  function open(i: number) {
    flushSync(() => { setStep(i); setReached((r) => Math.max(r, i)); });
    if (top.current && top.current.getBoundingClientRect().top < 0) top.current.scrollIntoView();
    section(i)?.querySelector<HTMLElement>("h2")?.focus({ preventScroll: true });
  }

  /** Opens a step, or stops at the first earlier step with a missing or invalid answer and points to it. */
  function go(target: number) {
    for (let i = 0; i < target; i++) {
      const bad = Array.from(section(i)?.querySelectorAll<Field>("input, select, textarea") ?? []).find((el) => !el.validity.valid);
      if (!bad) continue;
      if (i !== step) open(i);
      bad.reportValidity();
      return;
    }
    open(target);
  }

  const heading = (i: number) => (
    <div>
      <h2 className="h2 outline-none!" tabIndex={-1}>{STEPS[i].title}</h2>
      <p className="text-sm text-mute mt-1">{STEPS[i].hint}</p>
    </div>
  );
  const roomList = ROOM_KINDS.filter(([k]) => rooms[k] > 0).map(([k, res, com]) => `${comm ? com : res}: ${rooms[k]}`).join(", ");
  const extraList = PRICING.extras.filter((x) => extras.includes(x.id)).map((x) => x.name).join(", ");
  const summary = [
    [`${address}, ${city}`, `${comm ? "Commercial" : "Residential"}, ${PRICING.phase[phase].name.toLowerCase()}`],
    [`${sqft.toLocaleString("en-CA")} sq ft, ${floors} floor${floors === 1 ? "" : "s"}, ${windows} interior window${windows === 1 ? "" : "s"}`, roomList],
    [`${PRICING.condition[condition].name} condition, ${files.length || "no"} ${video ? "file" : "photo"}${files.length === 1 ? "" : "s"}`, extraList || "No add-ons"],
    [date && new Date(`${date}T12:00`).toLocaleDateString("en-CA", { weekday: "long", month: "long", day: "numeric", year: "numeric" }), `${arrival}${afterHours ? ", after-hours or weekend" : ""}`],
  ];

  return (
    <div className="grid lg:grid-cols-[minmax(0,1fr)_360px] gap-8 items-start">
      <form ref={form} action={requestQuote} onSubmit={() => { sent.current = true; }} className="grid grid-cols-[minmax(0,1fr)] gap-5" onKeyDown={(e) => {
        // Enter in a field moves on instead of sending a half-finished request
        if (e.key !== "Enter" || !(e.target instanceof HTMLInputElement) || e.target.type === "file") return;
        e.preventDefault();
        if (step < STEPS.length - 1) go(step + 1);
      }}>
        <h1 className="h1 relative">Get a post-construction cleaning quote<span ref={top} className="absolute -bottom-5" /></h1>
        <RequestProgress steps={STEP_NAMES} step={step} reached={reached} onGo={go} />

        <section data-step={0} className={`card grid gap-4 ${show(0)}`}>
          {heading(0)}
          <fieldset><legend className="font-semibold mb-2">Type of property</legend>
            <div className="grid grid-cols-2 gap-2">{(["residential", "commercial"] as const).map((s) => <label key={s} className={`card-w !p-3 cursor-pointer capitalize ${sector === s ? "!border-brand ring-2 ring-brand/20" : ""}`}><input type="radio" name="sector" value={s} checked={sector === s} onChange={() => setSector(s)} className="sr-only" /><b>{s}</b></label>)}</div>
          </fieldset>
          <fieldset><legend className="font-semibold mb-2">Which clean?</legend>
            <div className="grid sm:grid-cols-2 gap-2">{(Object.keys(PRICING.phase) as Phase[]).map((p) => <label key={p} className={`card-w !p-3 cursor-pointer ${phase === p ? "!border-brand ring-2 ring-brand/20" : ""}`}><input type="radio" name="phase" value={p} checked={phase === p} onChange={() => setPhase(p)} className="sr-only" /><b className="block">{PRICING.phase[p].name}</b><span className="text-sm text-mute">{PRICING.phase[p].desc}</span></label>)}</div>
          </fieldset>
          <div className="grid sm:grid-cols-2 gap-3">
            <label className="label sm:col-span-2">Street address<input name="address" className="input" value={address} onChange={(e) => setAddress(e.target.value)} required pattern=".*\S.*" title="Enter the street address" autoComplete="street-address" /></label>
            <label className="label">Unit or suite<input name="unit" className="input" /></label>
            <label className="label">City<select name="city" className="input" value={city} onChange={(e) => setCity(e.target.value)}>{CITIES.map((c) => <option key={c}>{c}</option>)}</select></label>
            <label className="label">Property type<input name="propertyType" className="input" defaultValue={comm ? "Office fit-out" : "New build house"} /></label>
            <label className="label">Parking<input name="parking" className="input" defaultValue="Driveway" /></label>
            <label className="label sm:col-span-2">Access instructions<input name="access" className="input" placeholder="Lockbox, site super, concierge…" /></label>
            <label className="flex items-center gap-2 text-sm sm:col-span-2"><input type="checkbox" name="elevator" checked={elevator} onChange={(e) => setElevator(e.target.checked)} className="size-5" />High-rise: we need to book the elevator</label>
          </div>
        </section>

        <section data-step={1} className={`card grid gap-4 ${show(1)}`}>
          {heading(1)}
          <div className="grid grid-cols-3 gap-3 items-end">
            <label className="label">Square feet<input name="sqft" type="number" min={100} className="input" value={sqft} onChange={(e) => setSqft(Number(e.target.value) || 0)} /></label>
            <label className="label">Floors<input name="floors" type="number" min={1} className="input" value={floors} onChange={(e) => setFloors(Number(e.target.value) || 1)} /></label>
            <label className="label">Interior windows<input name="windows" type="number" min={0} className="input" value={windows} onChange={(e) => setWindows(Number(e.target.value) || 0)} /></label>
          </div>
          <div className="grid sm:grid-cols-2 gap-2">
            {ROOM_KINDS.map(([k, res, com]) => (
              <div key={k} className="flex items-center justify-between bg-white border border-line rounded-xl pl-3 pr-1 py-1 gap-2">
                <span className="text-sm">{comm ? com : res}</span>
                <div className="flex items-center gap-1">
                  <button type="button" className="size-11 rounded-lg border border-line bg-panel text-xl" aria-label={`Fewer ${comm ? com : res}`} onClick={() => setRooms((r) => ({ ...r, [k]: Math.max(0, r[k] - 1) }))}>−</button>
                  <output className="w-7 text-center font-semibold">{rooms[k]}</output>
                  <button type="button" className="size-11 rounded-lg border border-line bg-panel text-xl" aria-label={`More ${comm ? com : res}`} onClick={() => setRooms((r) => ({ ...r, [k]: r[k] + 1 }))}>+</button>
                  <input type="hidden" name={`room_${k}`} value={rooms[k]} />
                </div>
              </div>
            ))}
          </div>
        </section>

        <section data-step={2} className={`card grid gap-4 ${show(2)}`}>
          {heading(2)}
          <fieldset><legend className="font-semibold mb-2">How messy is it?</legend>
            <div className="grid grid-cols-3 gap-2">{(Object.keys(PRICING.condition) as Condition[]).map((c) => <label key={c} className={`card-w !p-3 cursor-pointer ${condition === c ? "!border-brand ring-2 ring-brand/20" : ""}`}><input type="radio" name="condition" value={c} checked={condition === c} onChange={() => setCondition(c)} className="sr-only" /><b>{PRICING.condition[c].name}</b></label>)}</div>
          </fieldset>
          <fieldset><legend className="font-semibold mb-2">Add-ons</legend>
            <div className="grid sm:grid-cols-2 gap-2">{PRICING.extras.map((x) => (
              <label key={x.id} className="flex gap-3 items-start bg-white border border-line rounded-xl p-3 text-sm">
                <input type="checkbox" name="extras" value={x.id} checked={extras.includes(x.id)} onChange={(e) => setExtras((s) => (e.target.checked ? [...s, x.id] : s.filter((y) => y !== x.id)))} className="size-5 mt-0.5" />
                <span><b className="block">{x.name}</b><span className="text-mute">{x.desc}</span></span>
              </label>
            ))}</div>
          </fieldset>
          <label className="label">Anything else? (trades finished, surfaces to protect, deadlines)<textarea name="scope" className="input" /></label>
          <div className="grid gap-2">
            <label className="label">{video ? "Photos or short videos of the site" : "Photos of the site"}
              <PhotoInput name="photos" accept={video ? "image/*,video/mp4,video/quicktime" : "image/*"} multiple onFiles={setFiles} />
            </label>
            <p className="text-xs text-mute">Our AI site scan reads the photos for condition and surfaces; the office checks every quote before it&rsquo;s final. {files.length > 0 && `${files.length} file${files.length > 1 ? "s" : ""} ready.`}</p>
          </div>
        </section>

        <section data-step={3} className={`card grid gap-4 ${show(3)}`}>
          {heading(3)}
          <div className="grid sm:grid-cols-2 gap-3">
            <label className="label">Preferred date<input name="date" type="date" className="input" value={date} min={ymd(new Date())} onChange={(e) => setDate(e.target.value)} required /></label>
            <label className="label">Arrival window<select name="arrival" className="input" value={arrival} onChange={(e) => setArrival(e.target.value)}>{ARRIVALS.map((a) => <option key={a}>{a}</option>)}</select></label>
          </div>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="afterHours" checked={afterHours} onChange={(e) => setAfterHours(e.target.checked)} className="size-5" />After-hours or weekend (+20%)</label>
          <p className="text-sm text-mute">Under 72 hours away counts as a rush (+15%).</p>
        </section>

        <section data-step={4} className={`card grid gap-4 text-sm ${show(4)}`}>
          {heading(4)}
          <ul className="grid gap-2">
            {summary.map(([main, more], i) => (
              <li key={STEP_NAMES[i]} className="flex items-start justify-between gap-3 bg-white border border-line rounded-xl p-3">
                <div className="min-w-0 break-words"><b className="block text-mute text-xs">{STEP_NAMES[i]}</b><span className="block font-semibold">{main}</span><span className="text-mute">{more}</span></div>
                <button type="button" className="btn" aria-label={`Edit ${STEP_NAMES[i].toLowerCase()}`} onClick={() => go(i)}>Edit</button>
              </li>
            ))}
          </ul>
          <p>The office reviews your request and confirms a firm price, usually the same day. You book by paying a {Math.round(PRICING.deposit * 100)}% deposit.</p>
          <Submit />
        </section>

        <div className="flex justify-between">
          <button type="button" className="btn" disabled={step === 0} onClick={() => open(step - 1)}>Back</button>
          {step < STEPS.length - 1 && <button type="button" className="btn-pri" onClick={() => go(step + 1)}>Next: {STEPS[step + 1].name}</button>}
        </div>
      </form>

      <aside className="bg-deep text-white rounded-2xl p-5 lg:sticky lg:top-4" aria-live="polite">
        <p className="text-sm text-blue-200">Estimated price, before HST</p>
        <p className="text-4xl font-extrabold tabular-nums mt-1">{money(q.low).replace(".00", "")} to {money(q.high).replace(".00", "")}</p>
        <p className="text-sm text-blue-100">About {q.hours} h with a crew of {q.crew}</p>
        <ul className="mt-4 border-t border-white/20 text-sm">{q.lines.map(([l, v], i) => <li key={i} className="flex justify-between gap-3 py-1.5 border-b border-white/10"><span>{l}</span><span className="tabular-nums whitespace-nowrap">{money(v)}</span></li>)}</ul>
        <p className="text-sm mt-3">Deposit to book: <b>{money(dep)}</b> (25% incl. 13% HST)</p>
        <p className="text-xs text-blue-200 mt-2">Final price confirmed after photo review.</p>
      </aside>
    </div>
  );
}
