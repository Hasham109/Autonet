import { validateIntent } from "../engine/compiler";
import type { NetworkIntent } from "../types/network";

export const MAX_INTENT_BYTES = 1024 * 1024; // 1 MB

export type ParseIntentResult =
  | { ok: true; intent: NetworkIntent; formatted: string }
  | { ok: false; error: string };

/** Parse raw JSON text (stripping any UTF-8 BOM) and validate against NetworkIntent schema. */
export function parseIntentText(raw: string): ParseIntentResult {
  const clean = raw.replace(/^\uFEFF/, "");
  let parsed: unknown;
  try {
    parsed = JSON.parse(clean);
  } catch (e) {
    return { ok: false, error: `JSON syntax error: ${(e as Error).message}` };
  }
  const errs = validateIntent(parsed);
  if (errs.length) return { ok: false, error: errs.join(" ") };
  const intent = parsed as NetworkIntent;
  return { ok: true, intent, formatted: JSON.stringify(intent, null, 2) };
}

/** Validate basic file constraints before reading a dropped or selected local file. */
export function validateImportFile(file: { name: string; size: number; type?: string }): string | null {
  if (file.size === 0) return `File "${file.name}" is empty.`;
  if (file.size > MAX_INTENT_BYTES) {
    const kb = Math.round(file.size / 1024);
    return `File "${file.name}" is too large (${kb} KB). Maximum supported size is 1024 KB.`;
  }
  const nameLower = file.name.toLowerCase();
  const mime = (file.type ?? "").toLowerCase();
  const isJsonExt = nameLower.endsWith(".json");
  const isJsonMime = mime === "application/json" || mime === "text/json" || mime === "text/plain";
  if (!isJsonExt && !isJsonMime) {
    return `Unsupported file "${file.name}". Please upload a .json network intent file.`;
  }
  return null;
}

/** Validate that an external import URL uses http(s) and is syntactically valid. */
export function validateImportUrl(rawUrl: string): { ok: true; url: string } | { ok: false; error: string } {
  const trimmed = rawUrl.trim();
  if (!trimmed) return { ok: false, error: "Enter a JSON URL to import." };
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, error: "Invalid URL format. Include https:// or http://." };
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    return { ok: false, error: "Only http:// and https:// URLs are supported." };
  }
  return { ok: true, url: parsed.toString() };
}

/** Fetch a remote JSON intent from an http(s) URL with timeout and size checks. */
export async function fetchIntentFromUrl(
  rawUrl: string,
  fetchFn: typeof fetch = fetch,
  timeoutMs = 10000,
): Promise<{ ok: true; text: string; sourceLabel: string } | { ok: false; error: string }> {
  const checked = validateImportUrl(rawUrl);
  if (!checked.ok) return checked;

  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), timeoutMs);
  try {
    const res = await fetchFn(checked.url, {
      headers: { Accept: "application/json, text/plain;q=0.9" },
      signal: ac.signal,
    });
    if (!res.ok) {
      return { ok: false, error: `Failed to fetch URL (HTTP ${res.status} ${res.statusText || ""}).`.trim() };
    }
    const text = await res.text();
    if (!text.trim()) return { ok: false, error: "Remote URL returned an empty response." };
    if (new TextEncoder().encode(text).byteLength > MAX_INTENT_BYTES) {
      return { ok: false, error: "Remote response exceeds the 1 MB maximum size." };
    }
    const u = new URL(checked.url);
    const tail = u.pathname.split("/").filter(Boolean).pop();
    const sourceLabel = tail ? `${tail} (URL)` : u.hostname;
    return { ok: true, text, sourceLabel };
  } catch (e) {
    if ((e as Error).name === "AbortError") {
      return { ok: false, error: "Request timed out while fetching remote JSON." };
    }
    return {
      ok: false,
      error: "Could not fetch URL (network error or blocked by remote CORS policy). Download the file and upload it locally instead.",
    };
  } finally {
    clearTimeout(timer);
  }
}
