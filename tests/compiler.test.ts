import { describe, expect, it } from "vitest";
import { compile, CompileError } from "../src/engine/compiler";
import { PRESETS } from "../src/data/presets";
import { shortestPath } from "../src/engine/pathfinder";
import type { NetworkIntent } from "../src/types/network";

const base = (): NetworkIntent => structuredClone(PRESETS.enterprise.intent);

function noOverlap(ranges: { start: number; size: number }[]) {
  const s = [...ranges].sort((a, b) => a.start - b.start);
  for (let i = 1; i < s.length; i++) expect(s[i].start).toBeGreaterThanOrEqual(s[i - 1].start + s[i - 1].size);
}

describe("compiler", () => {
  it("packs 50/25/20/10 hosts as /26 /27 /27 /28", () => {
    const i = base();
    i.branches = [];
    i.server_zone.hosts = 4; // 8-block -> /29, goes last
    const p = compile(i);
    const v = p.hqVlans.map((s) => `${s.network}/${s.prefix}`);
    expect(v).toEqual(["192.168.10.0/26", "192.168.10.64/27", "192.168.10.96/27", "192.168.10.128/28"]);
  });

  it("is zero-overlap and binary-aligned for every preset", () => {
    for (const k of Object.keys(PRESETS)) {
      const p = compile(structuredClone(PRESETS[k].intent));
      noOverlap(p.lan.map((s) => ({ start: s.networkInt, size: s.blockSize })));
      noOverlap(p.wan.map((w) => ({ start: w.subnet.networkInt, size: 4 })));
      for (const s of p.lan) expect(s.networkInt % s.blockSize).toBe(0);
      // descending order
      for (let n = 1; n < p.lan.length; n++) expect(p.lan[n - 1].blockSize).toBeGreaterThanOrEqual(p.lan[n].blockSize);
    }
  });

  it("sizes all branches uniformly (FLSM) to the largest", () => {
    const i = base();
    i.branches = [{ name: "A", hosts: 5 }, { name: "B", hosts: 28 }, { name: "C", hosts: 2 }];
    const p = compile(i);
    expect(new Set(p.branches.map((b) => b.prefix))).toEqual(new Set([27]));
    expect(p.branches.every((b) => b.type === "FLSM")).toBe(true);
  });

  it("throws LAN overflow", () => {
    const i = base();
    i.hq_vlans.push({ id: 50, name: "Big", hosts: 200 });
    expect(() => compile(i)).toThrow(/LAN IP Overflow/);
    expect(() => compile(i)).toThrow(CompileError);
  });

  it("throws WAN overflow", () => {
    const i = base();
    i.wan_base_cidr = "10.10.10.0/28"; // 4 links max, need 7
    expect(() => compile(i)).toThrow(/WAN IP Overflow/);
  });

  it("derives gateway/broadcast/wildcard", () => {
    const p = compile(base());
    const eng = p.hqVlans.find((v) => v.vlan === 10)!;
    expect(eng.gateway).toBe("192.168.10.1");
    expect(eng.mask).toBe("255.255.255.192");
    expect(eng.wildcard).toBe("0.0.0.63");
    expect(eng.broadcast).toBe("192.168.10.63");
    expect(eng.lastUsable).toBe("192.168.10.62");
  });

  it("allocates one /30 per link incl. branches", () => {
    const p = compile(base());
    expect(p.wan.length).toBe(5 + 2);
    expect(p.wan[0].subnet.network).toBe("10.10.10.0");
    expect(p.wan[0].ipA).toBe("10.10.10.1");
    expect(p.wan[1].subnet.network).toBe("10.10.10.4");
  });

  it("reports efficiency", () => {
    const p = compile(base());
    expect(p.efficiency.percentSaved).toBeGreaterThan(0);
    expect(p.efficiency.freeIps).toBe(256 - p.efficiency.totalLanRequired);
  });

  it("validates malformed intents", () => {
    expect(() => compile({} as NetworkIntent)).toThrow(CompileError);
    const i = base();
    i.lan_base_cidr = "192.168.10.5/24";
    expect(() => compile(i)).toThrow(/boundary/);
  });
});

describe("pathfinder", () => {
  const edges = [
    { id: "HQ-A", a: "HQ", b: "A", up: true },
    { id: "A-B", a: "A", b: "B", up: true },
    { id: "A-C", a: "A", b: "C", up: true },
    { id: "B-C", a: "B", b: "C", up: true },
    { id: "C-S", a: "C", b: "S", up: true },
  ];
  it("primary path", () => {
    expect(shortestPath(edges, "HQ", "S").nodes).toEqual(["HQ", "A", "C", "S"]);
  });
  it("fails over via B", () => {
    const e = edges.map((x) => (x.id === "A-C" ? { ...x, up: false } : x));
    expect(shortestPath(e, "HQ", "S").nodes).toEqual(["HQ", "A", "B", "C", "S"]);
  });
  it("unreachable", () => {
    const e = edges.map((x) => (x.id === "C-S" ? { ...x, up: false } : x));
    expect(shortestPath(e, "HQ", "S").reachable).toBe(false);
  });
});
