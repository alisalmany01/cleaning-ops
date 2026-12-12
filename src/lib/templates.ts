import type { RoomKey } from "./pricing";

/** Sections the crew photographs per room type. Edit to change the checklist. */
export const SECTIONS: Record<string, string[]> = {
  kitchen: ["Cabinets in and out", "Counters", "Backsplash", "Appliances", "Sink and faucet", "Floor"],
  bath: ["Shower and glass", "Tub", "Vanity and mirror", "Toilet", "Tile and grout", "Floor"],
  powder: ["Vanity and mirror", "Toilet", "Floor"],
  bed: ["Closet", "Windows and tracks", "Baseboards and outlets", "Floor"],
  living: ["Windows and tracks", "Light fixtures", "Baseboards", "Floor"],
  common: ["Shelving and surfaces", "Floor"],
  stairs: ["Railings and spindles", "Treads", "Baseboards"],
};

const NAMES: Record<RoomKey, [string, string]> = {
  kitchen: ["Kitchen", "Kitchenette"],
  bath: ["Bathroom", "Washroom"],
  powder: ["Powder room", "Single washroom"],
  bed: ["Bedroom", "Office"],
  living: ["Living area", "Open area"],
  common: ["Utility room", "Storage room"],
};

export function roomsFor(counts: Record<RoomKey, number>, sector: string, floors: number) {
  const out: { name: string; kind: string; sections: string[] }[] = [];
  const order: RoomKey[] = ["kitchen", "bath", "powder", "bed", "living", "common"];
  for (const k of order) {
    const n = counts[k] || 0;
    for (let i = 1; i <= n; i++) {
      const base = NAMES[k][sector === "commercial" ? 1 : 0];
      out.push({ name: n > 1 ? `${base} ${i}` : base, kind: k, sections: SECTIONS[k] });
    }
  }
  if (floors > 1 && sector === "residential") out.push({ name: "Stairs and halls", kind: "stairs", sections: SECTIONS.stairs });
  return out;
}

export const WALKTHROUGH = [
  "No dust on ledges, door tops, vents",
  "Windows, tracks and sills streak free",
  "Floors clean, no residue or haze",
  "Damage matches the arrival photos",
  "All garbage removed from site",
  "Lockbox reset, lights off, doors locked",
];

/** Rough kit estimate from size, rooms and condition. Supply names must match the Supply table. */
export function kitFor(sqft: number, counts: Record<RoomKey, number>, condition: string) {
  const heavy = condition === "heavy" ? 1.5 : 1;
  const wet = counts.bath + counts.powder + counts.kitchen;
  return [
    { name: "Microfiber cloths", qty: `× ${Math.ceil((sqft / 60) * heavy / 10) * 10}` },
    { name: "Plastic scrapers", qty: `× ${Math.max(4, Math.ceil(sqft / 400))}` },
    { name: "Mr. Clean Professional All-Surface Cleaner", qty: `${Math.max(1, Math.ceil(sqft / 2500))} gal` },
    { name: "Mr. Clean Professional Glass & Multi-Surface", qty: `${Math.max(1, Math.ceil(sqft / 2000))}` },
    { name: "Zep All-Purpose Cleaner & Degreaser", qty: counts.kitchen ? "1" : "0" },
    { name: "Zep Hardwood & Laminate Floor Cleaner", qty: "1" },
    { name: "Zep Grout Cleaner", qty: wet ? "1" : "0" },
    { name: "N95 masks", qty: `× ${condition === "heavy" ? 6 : 3}` },
  ].filter((k) => k.qty !== "0");
}
