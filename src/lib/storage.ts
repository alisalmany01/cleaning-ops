import "server-only";
import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import { db } from "./db";

/**
 * Photo storage. Files go to UPLOAD_DIR, which must be a persistent disk in
 * production (see compose.yaml), or ./storage/uploads locally. On hosts with no
 * permanent disk (Google AI Studio) PHOTO_STORE=database keeps them in PostgreSQL,
 * where space is tight: photos only, already shrunk by the browser.
 */
const ROOT = process.env.UPLOAD_DIR || path.join(process.cwd(), "storage", "uploads");
export const photosInDatabase = () => process.env.PHOTO_STORE === "database";

const EXT: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/heic": "heic", "video/mp4": "mp4", "video/quicktime": "mov" };

/** Validate an upload and read it into memory without storing it. */
export async function readFile(file: File) {
  if (!EXT[file.type]) throw new Error(`Unsupported file type ${file.type}`);
  if (photosInDatabase() && file.type.startsWith("video/")) throw new Error("Videos can't be uploaded on this version. Please use photos.");
  const maxMb = photosInDatabase() ? 3 : 25;
  if (file.size > maxMb * 1024 * 1024) throw new Error(`File too large (${maxMb} MB max)`);
  return { buf: Buffer.from(await file.arrayBuffer()), mediaType: file.type };
}

export async function saveUpload(file: File) {
  const { buf, mediaType } = await readFile(file);
  const name = `${Date.now()}-${crypto.randomBytes(6).toString("hex")}.${EXT[mediaType]}`;
  if (photosInDatabase()) await db.photoFile.create({ data: { name, data: new Uint8Array(buf) } });
  else {
    await fs.mkdir(ROOT, { recursive: true });
    await fs.writeFile(path.join(ROOT, name), buf);
  }
  return { path: name, buf, mediaType };
}

export async function readUpload(name: string) {
  if (!/^[\w.-]+$/.test(name)) throw new Error("bad name");
  if (photosInDatabase()) return (await db.photoFile.findUniqueOrThrow({ where: { name } })).data;
  return fs.readFile(path.join(ROOT, name));
}

export const photoUrl = (p: string) => (p.startsWith("/") || p.startsWith("http") ? p : `/api/files/${p}`);
