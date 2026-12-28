import { describe, expect, it } from "vitest";
import { PRESETS } from "../src/data/presets";
import { fetchIntentFromUrl, MAX_INTENT_BYTES, parseIntentText, validateImportFile, validateImportUrl } from "../src/utils/intentImport";

describe("intentImport", () => {
  it("parses valid intent JSON and strips UTF-8 BOM", () => {
    const raw = "\uFEFF" + JSON.stringify(PRESETS.enterprise.intent);
    const res = parseIntentText(raw);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.intent.network_name).toBe("AutoNet Enterprise WAN");
      expect(res.formatted).toContain("\n");
    }
  });

  it("rejects syntax errors and schema errors cleanly", () => {
    const badSyntax = parseIntentText("{ invalid");
    expect(badSyntax.ok).toBe(false);
    if (!badSyntax.ok) expect(badSyntax.error).toContain("JSON syntax error");

    const badSchema = parseIntentText(JSON.stringify({ network_name: "OnlyName" }));
    expect(badSchema.ok).toBe(false);
    if (!badSchema.ok) expect(badSchema.error).toContain("domain_name");
  });

  it("validates local upload files", () => {
    expect(validateImportFile({ name: "campus.json", size: 512, type: "" })).toBeNull();
    expect(validateImportFile({ name: "intent.txt", size: 512, type: "application/json" })).toBeNull();
    expect(validateImportFile({ name: "empty.json", size: 0, type: "application/json" })).toContain("empty");
    expect(validateImportFile({ name: "huge.json", size: MAX_INTENT_BYTES + 1, type: "application/json" })).toContain("too large");
    expect(validateImportFile({ name: "diagram.png", size: 1024, type: "image/png" })).toContain("Unsupported file");
  });

  it("validates remote URLs", () => {
    expect(validateImportUrl("https://raw.githubusercontent.com/org/repo/main/intent.json")).toEqual({
      ok: true,
      url: "https://raw.githubusercontent.com/org/repo/main/intent.json",
    });
    expect(validateImportUrl("")).toEqual({ ok: false, error: "Enter a JSON URL to import." });
    expect(validateImportUrl("ftp://example.com/intent.json").ok).toBe(false);
    expect(validateImportUrl("not a url").ok).toBe(false);
  });

  it("fetches remote JSON and handles HTTP/network failures", async () => {
    const body = JSON.stringify(PRESETS.hospital.intent);
    const okRes = await fetchIntentFromUrl("https://example.com/configs/hospital_intent.json", async () =>
      new Response(body, { status: 200, headers: { "Content-Type": "application/json" } }),
    );
    expect(okRes).toEqual({ ok: true, text: body, sourceLabel: "hospital_intent.json (URL)" });

    const notFound = await fetchIntentFromUrl("https://example.com/missing.json", async () =>
      new Response("Not Found", { status: 404, statusText: "Not Found" }),
    );
    expect(notFound.ok).toBe(false);
    if (!notFound.ok) expect(notFound.error).toContain("HTTP 404");

    const netErr = await fetchIntentFromUrl("https://example.com/cors.json", async () => {
      throw new TypeError("Failed to fetch");
    });
    expect(netErr.ok).toBe(false);
    if (!netErr.ok) expect(netErr.error).toContain("CORS");
  });
});
