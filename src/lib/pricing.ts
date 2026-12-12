/**
 * Quote engine. ALL RATES ARE PLACEHOLDER GUESSES (not confirmed by the owners),
 * based on public GTA ranges: rough $0.15-0.30/sq ft, final $0.25-0.50/sq ft.
 * Edit PRICING to change them; quotes are stored on the job when confirmed.
 */
export const PRICING = {
  phase: {
    rough: { name: "Rough clean", rate: 0.22, desc: "After drywall and trades: debris, dust, sweep and vacuum" },
    final: { name: "Final clean", rate: 0.38, desc: "Move-in ready: every surface, fixture, window and floor" },
    touchup: { name: "Touch-up clean", rate: 0.14, desc: "Before handover or walkthrough: spot clean and polish" },
    full: { name: "Full package", rate: 0.62, desc: "Rough, final and touch-up visits, bundled" },
  },
  commercialFactor: 0.85,
  bath: 40,
  kitchen: 60,
  roomHalfFor: ["rough", "touchup"],
  window: 7,
  condition: {
    light: { name: "Light", m: 0.9 },
    standard: { name: "Standard", m: 1 },
    heavy: { name: "Heavy", m: 1.3 },
  },
  extras: [
    { id: "debris", name: "Debris removal and haul-away", desc: "Up to one load", fee: 275 },
    { id: "vents", name: "Vent and register dust-out", desc: "All supply and return grilles", fee: 140 },
    { id: "overspray", name: "Paint, stucco and caulk residue", desc: "Glass, fixtures, floors", fee: 180 },
    { id: "stickers", name: "Sticker and label removal", desc: "Windows, appliances, fixtures", fee: 90 },
    { id: "appliances", name: "Inside appliances", desc: "Fridge, oven, dishwasher, microwave", fee: 120 },
    { id: "extwin", name: "Exterior windows, ground level", desc: "Priced per window", per: "window", fee: 10 },
    { id: "scrub", name: "Machine floor scrub", desc: "Hard floors, priced per sq ft", per: "sqft", fee: 0.12 },
    { id: "garage", name: "Garage, balcony or terrace", desc: "Sweep, wash, remove residue", fee: 95 },
  ],
  elevator: 60,
  afterHours: 0.2,
  rush: 0.15,
  minimum: 350,
  low: 0.9,
  high: 1.15,
  hst: 0.13,
  deposit: 0.25,
  travel: 40,
  far: ["Oshawa", "Whitby", "Burlington", "Milton", "Caledon", "Halton Hills", "King", "Georgina", "Newmarket", "Aurora"],
  perHour: 55,
} as const;

export const CITIES = [
  "Toronto", "Mississauga", "Brampton", "Vaughan", "Markham", "Richmond Hill", "Oakville", "Pickering", "Ajax",
  "Whitby", "Oshawa", "Burlington", "Milton", "Caledon", "Halton Hills", "King", "Newmarket", "Aurora", "Georgina",
];

export const ROOM_KINDS: [key: RoomKey, residential: string, commercial: string][] = [
  ["bed", "Bedrooms", "Offices"],
  ["bath", "Full bathrooms", "Washrooms"],
  ["powder", "Powder rooms", "Single-stall washrooms"],
  ["kitchen", "Kitchens", "Kitchenettes or break rooms"],
  ["living", "Living or open areas", "Open work areas"],
  ["common", "Laundry, mudroom, storage", "Storage, server, utility rooms"],
];

export type RoomKey = "bed" | "bath" | "powder" | "kitchen" | "living" | "common";
export type Phase = keyof typeof PRICING.phase;
export type Condition = keyof typeof PRICING.condition;

export interface QuoteInput {
  sector: "residential" | "commercial";
  phase: Phase;
  condition: Condition;
  sqft: number;
  rooms: Record<RoomKey, number>;
  windows: number;
  extras: string[];
  elevator: boolean;
  afterHours: boolean;
  city: string;
  date?: Date | null;
  now?: Date;
}

export interface Quote {
  lines: [string, number][]; // cents
  mid: number;
  low: number;
  high: number;
  crew: number;
  hours: number;
}

export function quote(r: QuoteInput): Quote {
  const P = PRICING;
  const ph = P.phase[r.phase];
  const half = (P.roomHalfFor as readonly string[]).includes(r.phase) ? 0.5 : 1;
  const comm = r.sector === "commercial";
  const L: [string, number][] = [];
  const rate = ph.rate * (comm ? P.commercialFactor : 1);
  L.push([`${ph.name}, ${r.sqft.toLocaleString("en-CA")} sq ft at $${rate.toFixed(2)}`, r.sqft * rate]);
  const baths = r.rooms.bath + r.rooms.powder * 0.5;
  if (baths) L.push([`Bathrooms (${r.rooms.bath} full, ${r.rooms.powder} powder)`, baths * P.bath * half]);
  if (r.rooms.kitchen) L.push([`Kitchens (${r.rooms.kitchen})`, r.rooms.kitchen * P.kitchen * half]);
  if (r.windows && r.phase !== "rough") L.push([`Interior windows and tracks (${r.windows})`, r.windows * P.window]);
  for (const x of P.extras)
    if (r.extras.includes(x.id)) {
      const per = "per" in x ? x.per : undefined;
      const v = per === "window" ? x.fee * (r.windows || 0) : per === "sqft" ? x.fee * r.sqft : x.fee;
      L.push([x.name, v]);
    }
  if (r.elevator) L.push(["High-rise: elevator booking and carry time", P.elevator]);
  if ((P.far as readonly string[]).includes(r.city)) L.push([`Travel, ${r.city}`, P.travel]);
  let sub = L.reduce((a, b) => a + b[1], 0);
  const c = P.condition[r.condition];
  if (c.m !== 1) {
    L.push([`Site condition: ${c.name} (x${c.m})`, sub * (c.m - 1)]);
    sub *= c.m;
  }
  if (r.afterHours) {
    L.push(["After-hours or weekend (+20%)", sub * P.afterHours]);
    sub *= 1 + P.afterHours;
  }
  const now = r.now ?? new Date();
  const days = r.date ? (r.date.getTime() - now.getTime()) / 864e5 : 99;
  if (days < 3) {
    L.push(["Rush, under 72 hours (+15%)", sub * P.rush]);
    sub *= 1 + P.rush;
  }
  if (sub < P.minimum) {
    L.push(["Minimum job top-up", P.minimum - sub]);
    sub = P.minimum;
  }
  const crew = r.sqft > 4000 ? 4 : r.sqft > 2200 ? 3 : 2;
  const cents = (d: number) => Math.round(d * 100);
  return {
    lines: L.map(([l, v]) => [l, cents(v)]),
    mid: cents(sub),
    low: cents(sub * P.low),
    high: cents(sub * P.high),
    crew,
    hours: Math.round((sub / P.perHour / crew) * 2) / 2,
  };
}

export const withHst = (cents: number, rate: number = PRICING.hst) => Math.round(cents * (1 + rate));
export const hstOf = (cents: number, rate: number = PRICING.hst) => Math.round(cents * rate);
