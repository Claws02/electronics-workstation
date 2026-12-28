/**
 * A job card as one line of text, so it survives a chat, a link or a paste:
 * claw-job.1.<crc32 of the JSON>.<z = deflated, j = plain>.<base64url>
 * The checksum catches a cut-off or altered copy. The workshop reads the same line.
 */
const CODE = /claw-job\.1\.([0-9a-f]{8})\.([zj])\.([A-Za-z0-9_-]+)/;
/** Refuse anything that unpacks past this (a real card is a few tens of KB). */
export const MAX_CARD_BYTES = 2_000_000;

export function crc32(bytes: Uint8Array): string {
  let c = 0xffffffff;
  for (const b of bytes) {
    c ^= b;
    for (let i = 0; i < 8; i++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return ((c ^ 0xffffffff) >>> 0).toString(16).padStart(8, "0");
}

function toBase64Url(bytes: Uint8Array): string {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(text: string): Uint8Array {
  const s = atob(text.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(s, (ch) => ch.charCodeAt(0));
}

async function pipe(bytes: Uint8Array, stream: { readable: ReadableStream; writable: WritableStream }): Promise<Uint8Array> {
  const reader = (new Blob([bytes.slice().buffer as ArrayBuffer]).stream() as ReadableStream).pipeThrough(stream).getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > MAX_CARD_BYTES) { void reader.cancel(); throw new Error("too big"); }
    chunks.push(value);
  }
  const out = new Uint8Array(size);
  let at = 0;
  for (const c of chunks) { out.set(c, at); at += c.length; }
  return out;
}

export async function encodeCard(json: string): Promise<string> {
  const bytes = new TextEncoder().encode(json);
  const zip = typeof CompressionStream !== "undefined";
  const body = zip ? await pipe(bytes, new CompressionStream("deflate-raw")) : bytes;
  return `claw-job.1.${crc32(bytes)}.${zip ? "z" : "j"}.${toBase64Url(body)}`;
}

export type Decoded = { ok: true; json: string } | { ok: false; error: string };

export const hasCode = (text: string): boolean => CODE.test(text);

/** Finds a card's line anywhere in the text (a whole chat message is fine). */
export async function decodeCard(text: string): Promise<Decoded> {
  const m = CODE.exec(text);
  if (!m) return { ok: false, error: "There's no job card in that text." };
  if (m[2] === "z" && typeof DecompressionStream === "undefined") return { ok: false, error: "This browser is too old to open a card from a link. Open the card's file instead." };
  try {
    const raw = fromBase64Url(m[3]);
    const bytes = m[2] === "z" ? await pipe(raw, new DecompressionStream("deflate-raw")) : raw;
    if (bytes.length <= MAX_CARD_BYTES && crc32(bytes) === m[1]) return { ok: true, json: new TextDecoder().decode(bytes) };
  } catch {
    // Reported below: a damaged line fails to unpack or fails the checksum.
  }
  return { ok: false, error: "This job card is damaged or was cut off. Copy all of it and try again." };
}
