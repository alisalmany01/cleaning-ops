import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";

/**
 * Vision checks powered by Claude.
 * Live mode needs ANTHROPIC_API_KEY (or AI_LIVE=1 with another Anthropic credential).
 * Without it every function returns a clearly-labelled demo result so the whole
 * workflow can be tried for free.
 */
export const MODEL = "claude-opus-5-5";
export const aiLive = () => Boolean(process.env.ANTHROPIC_API_KEY || process.env.AI_LIVE === "1");

let _client: Anthropic | null = null;
const client = () => (_client ??= new Anthropic());

type Img = { data: Buffer; mediaType: string };
const imageBlock = (i: Img) => ({
  type: "image" as const,
  source: { type: "base64" as const, media_type: i.mediaType as "image/jpeg" | "image/png" | "image/webp", data: i.data.toString("base64") },
});

const HOUSE_RULES = `House rules for this company (post-construction cleaning, Greater Toronto Area):
- Preferred products: Mr. Clean Professional line and Zep. Name the specific product when one fits; otherwise describe the product type and say the brand is still to be chosen.
- Never steam hardwood or laminate. Steam is for tile, grout and fixtures.
- Grout cleaner on tile grout only, never on natural stone or quartz.
- Quartz and natural stone: soften with warm water, lift with a plastic scraper, then a neutral stone-safe cleaner. No acids, no green scour pads, no metal blades.
- Always test in a hidden spot first.`;

async function ask<T extends z.ZodType>(schema: T, system: string, images: Img[], text: string): Promise<z.infer<T>> {
  const res = await client().beta.messages.parse({
    model: MODEL,
    max_tokens: 16000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: "medium", format: betaZodOutputFormat(schema) },
    system,
    messages: [{ role: "user", content: [...images.map(imageBlock), { type: "text", text }] }],
  });
  if (res.stop_reason === "refusal") throw new Error("The AI declined this photo. Ask your lead to check it.");
  if (!res.parsed_output) throw new Error("The AI returned no result. Try the photo again.");
  return res.parsed_output as z.infer<T>;
}

/* ---------------- Room / section photo QC ---------------- */

export const PhotoCheck = z.object({
  result: z.enum(["pass", "reclean_required", "retake"]),
  summary: z.string().describe("One short sentence for the crew member"),
  findings: z.array(z.object({ issue: z.string(), where: z.string(), fix: z.string() })),
  surfaces: z.array(z.string()),
});
export type PhotoCheckT = z.infer<typeof PhotoCheck> & { source: string };

export async function checkSectionPhoto(img: Img, room: string, section: string, tries: number): Promise<PhotoCheckT> {
  if (!aiLive()) return demoPhotoCheck(room, section, tries);
  const out = await ask(
    PhotoCheck,
    `You are the quality-control inspector for a post-construction cleaning crew. You judge one photo of one section of one room against a move-in-ready standard: no drywall dust, paint or caulk residue, stickers, streaks, grout haze, fingerprints, debris, or smears.
Return "pass" only if the visible area meets that standard. Return "reclean_required" with each problem, where it is, and the exact fix. Return "retake" if the photo is too dark, blurry, or does not show the section.
${HOUSE_RULES}
Write for a crew member reading on a phone: short, plain, specific.`,
    [img],
    `Room: ${room}\nSection: ${section}\nAttempt number: ${tries + 1}`,
  );
  return { ...out, source: MODEL };
}

function demoPhotoCheck(room: string, section: string, tries: number): PhotoCheckT {
  const wet = /tile|backsplash|shower|glass|grout|tub|sink|mirror/i.test(section);
  if (tries === 0 && wet)
    return {
      source: "demo",
      result: "reclean_required",
      summary: "Demo result: two spots need another pass.",
      findings: [
        { issue: "Grout haze on tile", where: "lower left", fix: "Zep Grout Cleaner (tile only) with a white pad, rinse, then buff dry." },
        { issue: "Drywall dust on outlet cover", where: "right side", fix: "Wipe with a damp microfiber cloth." },
      ],
      surfaces: ["ceramic tile", "painted drywall"],
    };
  return { source: "demo", result: "pass", summary: "Demo result: meets the clean standard.", findings: [], surfaces: [] };
}

/* ---------------- Stain and surface help ---------------- */

export const StainHelp = z.object({
  surface: z.string(),
  surfaceConfidence: z.enum(["high", "medium", "low"]),
  stain: z.string(),
  steps: z.array(z.string()),
  products: z.array(z.string()),
  avoid: z.array(z.string()),
  askLead: z.boolean().describe("true if the surface is uncertain or the fix risks damage"),
});
export type StainHelpT = z.infer<typeof StainHelp> & { source: string };

export async function stainHelp(img: Img, note: string): Promise<StainHelpT> {
  if (!aiLive())
    return {
      source: "demo",
      surface: "Quartz countertop",
      surfaceConfidence: "medium",
      stain: "Dried drywall compound",
      steps: [
        "Lay a warm, damp microfiber on the spot for 2 minutes to soften it.",
        "Lift with a plastic scraper held flat.",
        "Clean with a neutral stone-safe cleaner, then buff dry.",
      ],
      products: ["Warm water", "Plastic scraper", "Stone-safe neutral cleaner (brand to be chosen)"],
      avoid: ["Grout cleaner or any acid", "Green scour pads", "Metal razor blades"],
      askLead: false,
    };
  const out = await ask(
    StainHelp,
    `You help post-construction cleaners identify a surface and a mess from a close-up photo and choose a safe method.
${HOUSE_RULES}
If you are not confident about the surface, say so with surfaceConfidence "low" and askLead true. Steps are short imperatives.`,
    [img],
    note ? `Crew note: ${note}` : "No note.",
  );
  return { ...out, source: MODEL };
}

/* ---------------- Client intake: AI site scan ---------------- */

export const SiteScan = z.object({
  condition: z.enum(["light", "standard", "heavy"]),
  observations: z.array(z.string()),
  suggestedExtras: z.array(z.enum(["debris", "vents", "overspray", "stickers", "appliances", "extwin", "scrub", "garage"])),
  surfaces: z.array(z.string()),
  cautions: z.array(z.string()),
});
export type SiteScanT = z.infer<typeof SiteScan> & { source: string };

export async function siteScan(imgs: Img[]): Promise<SiteScanT> {
  if (!aiLive() || imgs.length === 0)
    return {
      source: "demo",
      condition: "heavy",
      observations: ["Heavy drywall dust on floors and ledges", "Paint overspray on two window frames", "Manufacturer stickers on fixtures and glass"],
      suggestedExtras: ["overspray", "stickers", "vents"],
      surfaces: ["Hardwood", "Porcelain tile", "Quartz counters"],
      cautions: ["Hardwood: no steam", "Quartz: no acid-based cleaners"],
    };
  const out = await ask(
    SiteScan,
    `You review a homeowner's or builder's photos of a site that needs post-construction cleaning, to help price it. Judge overall condition, list what you see, suggest add-on services from the allowed ids, list surfaces that need special care.
Extras ids: debris (haul-away), vents, overspray (paint/stucco/caulk), stickers, appliances (inside), extwin (exterior windows), scrub (machine floor scrub), garage.
${HOUSE_RULES}`,
    imgs.slice(0, 8),
    "Here are the intake photos.",
  );
  return { ...out, source: MODEL };
}
