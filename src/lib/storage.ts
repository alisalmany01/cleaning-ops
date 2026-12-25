import "server-only";
import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";

/**
 * Photo storage. Files go to UPLOAD_DIR, which must be a persistent disk
 * in production (see compose.yaml), or ./storage/uploads locally. To move to object
 * storage later, change only saveUpload() and readUpload().
 */
const ROOT = process.env.UPLOAD_DIR || path.join(process.cwd(), "storage", "uploads");
const OK = new Set(["image/jpeg", "image/png", "image/webp", "image/heic", "video/mp4", "video/quicktime"]);
export const MAX_BYTES = 25 * 1024 * 1024;

export async function saveUpload(file: File) {
  if (!OK.has(file.type)) throw new Error(`Unsupported file type ${file.type}`);
  if (file.size > MAX_BYTES) throw new Error("File too large (25 MB max)");
  const ext = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/heic": "heic", "video/mp4": "mp4", "video/quicktime": "mov" }[file.type];
  const name = `${Date.now()}-${crypto.randomBytes(6).toString("hex")}.${ext}`;
  await fs.mkdir(ROOT, { recursive: true });
  const buf = Buffer.from(await file.arrayBuffer());
  await fs.writeFile(path.join(ROOT, name), buf);
  return { path: name, buf, mediaType: file.type };
}

export async function readUpload(name: string) {
  if (!/^[\w.-]+$/.test(name)) throw new Error("bad name");
  return fs.readFile(path.join(ROOT, name));
}

export const photoUrl = (p: string) => (p.startsWith("/") || p.startsWith("http") ? p : `/api/files/${p}`);
