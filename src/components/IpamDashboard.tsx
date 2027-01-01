import { useMemo, useState } from "react";
import { BarChart2, Building2, Check, Copy, MapPin, Network, Search, Server } from "./icons";
import type { CompiledPlan, Subnet, SubnetType } from "../types/network";
import { copyText } from "../utils/export";

const BAR_STYLE: Record<SubnetType, { bg: string; text: string }> = {
  VLSM: { bg: "#10b981", text: "text-slate-950" },
  FLSM: { bg: "#f59e0b", text: "text-slate-950" },
  WAN: { bg: "#7e22ce", text: "text-white" },
};

const BADGE_CLS: Record<SubnetType, string> = {
  VLSM: "border-emerald/40 bg-emerald/15 text-emerald",
  FLSM: "border-amberx/40 bg-amberx/15 text-amberx",
  WAN: "border-wan/40 bg-wan/15 text-wan",
};

type SortCol = "zone" | "vlan" | "name" | "reqHosts" | "network" | "type";

export default function IpamDashboard({ plan, stale, staleMessage }: { plan: CompiledPlan; stale: boolean; staleMessage?: string }) {
  const [filterType, setFilterType] = useState<"ALL" | SubnetType>("ALL");
  const [query, setQuery] = useState("");
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [copiedLabel, setCopiedLabel] = useState("");
  const [sortBy, setSortBy] = useState<{ col: SortCol; dir: "asc" | "desc" } | null>(null);

  const e = plan.efficiency;
  const base = plan.lan[0].networkInt;
  const allRows: Subnet[] = useMemo(() => [...plan.lan, ...plan.wan.map((w) => w.subnet)], [plan]);

  const counts = useMemo(
    () => ({
      ALL: allRows.length,
      VLSM: allRows.filter((r) => r.type === "VLSM").length,
      FLSM: allRows.filter((r) => r.type === "FLSM").length,
      WAN: allRows.filter((r) => r.type === "WAN").length,
    }),
    [allRows],
  );

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = allRows.filter((s) => {
      if (filterType !== "ALL" && s.type !== filterType) return false;
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.zone.toLowerCase().includes(q) ||
        `${s.network}/${s.prefix}`.includes(q) ||
        s.gateway.includes(q) ||
        s.mask.includes(q) ||
        (s.vlan !== null && String(s.vlan).includes(q))
      );
    });
    if (!sortBy) return filtered;
    const mul = sortBy.dir === "asc" ? 1 : -1;
    return [...filtered].sort((a, b) => {
      switch (sortBy.col) {
        case "zone":
          return mul * a.zone.localeCompare(b.zone);
        case "vlan":
          return mul * ((a.vlan ?? 9999) - (b.vlan ?? 9999));
        case "name":
          return mul * a.name.localeCompare(b.name);
        case "reqHosts":
          return mul * ((a.type === "WAN" ? 2 : a.reqHosts) - (b.type === "WAN" ? 2 : b.reqHosts));
        case "network":
          return mul * (a.networkInt - b.networkInt);
        case "type":
          return mul * a.type.localeCompare(b.type);
      }
    });
  }, [allRows, filterType, query, sortBy]);

  const toggleSort = (col: SortCol) => {
    setSortBy((prev) => {
      if (!prev || prev.col !== col) return { col, dir: "asc" };
      if (prev.dir === "asc") return { col, dir: "desc" };
      return null;
    });
  };

  const ariaSort = (col: SortCol): "ascending" | "descending" | "none" =>
    sortBy?.col === col ? (sortBy.dir === "asc" ? "ascending" : "descending") : "none";

  const sortArrow = (col: SortCol) => (sortBy?.col === col ? (sortBy.dir === "asc" ? " ↑" : " ↓") : " ↕");

  const R = 32;
  const C = 2 * Math.PI * R;

  const copyCell = async (key: string, val: string) => {
    if (await copyText(val)) {
      setCopiedKey(key);
      setCopiedLabel(`Copied ${val} to clipboard`);
      setTimeout(() => setCopiedKey(null), 1000);
    }
  };

  const zoneIcon = (zone: string) => {
    if (zone.includes("DMZ")) return <Server size={13} className="shrink-0 text-sky" />;
    if (zone.includes("ISP")) return <Network size={13} className="shrink-0 text-wan" />;
    return <Building2 size={13} className="shrink-0 text-cobalt dark:text-sky" />;
  };

  return (
    <section aria-label="IPAM matrix and efficiency audit" className="flex h-full min-h-0 min-w-0 flex-col gap-3.5">
      <span className="sr-only" role="status" aria-live="polite">
        {copiedLabel}
      </span>

      {/* Top Card: IPAM Matrix & Efficiency Audit */}
      <div className="panel shrink-0 overflow-hidden">
        <div className="panel-header flex-wrap">
          <BarChart2 size={15} className="shrink-0 text-cobalt dark:text-sky" />
          <h2 className="text-sm font-semibold tracking-tight text-ink">IPAM Matrix &amp; Efficiency Audit</h2>
          {stale && (
            <span className="rounded-md border border-amberx/45 bg-amberx/15 px-2 py-0.5 font-mono text-[11px] font-medium text-amberx">
              {staleMessage ?? "showing last valid plan"}
            </span>
          )}
          <span className="ml-auto inline-flex items-center gap-1.5 rounded-md border border-emerald/40 bg-emerald/15 px-2.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-emerald">
            <span className="h-2 w-2 rounded-full bg-emerald" aria-hidden="true" />
            {plan.intent.lan_base_cidr}
          </span>
        </div>

        <p className="sr-only">
          VLSM efficiency saved {e.percentSaved} percent compared to pure FLSM, avoiding {e.pureFlsmTotal} IPs. LAN utilization is{" "}
          {e.utilizationPct} percent with {e.totalLanRequired} of {e.lanCapacity} IPs allocated and {e.freeIps} free. {plan.wan.length} WAN
          transit links allocated.
        </p>

        <div className="grid grid-cols-1 gap-2.5 p-3 sm:grid-cols-2 min-[1440px]:grid-cols-4">
          {/* KPI 1: VLSM Savings Donut */}
          <div className="flex min-w-0 items-center gap-3 rounded-lg border border-line/75 bg-surface/50 p-2.5">
            <svg width="70" height="70" viewBox="0 0 80 80" role="img" aria-label={`${e.percentSaved}% saved vs pure FLSM`} className="shrink-0">
              <defs>
                <linearGradient id="vlsmRing" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#10b981" />
                  <stop offset="100%" stopColor="#38bdf8" />
                </linearGradient>
              </defs>
              <circle cx="40" cy="40" r={R} fill="none" stroke="rgb(var(--border-line))" strokeWidth="7" />
              <circle
                cx="40"
                cy="40"
                r={R}
                fill="none"
                stroke="url(#vlsmRing)"
                strokeWidth="7"
                strokeLinecap="round"
                strokeDasharray={`${(C * e.percentSaved) / 100} ${C}`}
                transform="rotate(-90 40 40)"
              />
              <text x="40" y="38" textAnchor="middle" fill="rgb(var(--text-primary))" className="font-mono text-[15px] font-bold tabular-nums">
                {e.percentSaved}%
              </text>
              <text x="40" y="51" textAnchor="middle" fill="rgb(var(--text-secondary))" className="text-[8.5px] font-semibold">
                Saved
              </text>
            </svg>
            <div className="min-w-0 leading-snug">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-muted">VLSM Gain</div>
              <div className="text-xs font-semibold text-ink">vs. Pure FLSM</div>
              <div className="mt-1 font-mono text-[11px] tabular-nums text-muted">{e.pureFlsmTotal} IPs avoided</div>
            </div>
          </div>

          {/* KPI 2: LAN Allocation */}
          <div className="flex min-w-0 flex-col justify-between rounded-lg border border-line/75 bg-surface/50 p-2.5">
            <div className="flex items-center justify-between gap-2 text-[11px]">
              <span className="font-semibold uppercase tracking-wide text-muted">LAN Usage</span>
              <span className="font-mono font-bold tabular-nums text-emerald">{e.utilizationPct}%</span>
            </div>
            <div className="my-1 font-mono text-base font-bold tabular-nums text-ink">
              {e.totalLanRequired} <span className="text-xs font-normal text-muted">/ {e.lanCapacity} IPs</span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-code" aria-hidden="true">
              <div
                className="h-full rounded-full"
                style={{
                  width: `${Math.min(100, e.utilizationPct)}%`,
                  background: "linear-gradient(90deg, #10b981 0%, #38bdf8 100%)",
                }}
              />
            </div>
            <div className="mt-1.5 font-mono text-[11px] tabular-nums text-muted">{e.freeIps} IPs unallocated</div>
          </div>

          {/* KPI 3: WAN Transit */}
          <div className="flex min-w-0 flex-col justify-between rounded-lg border border-line/75 bg-surface/50 p-2.5">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-muted">WAN Transit (/30)</div>
            <div className="my-1 font-mono text-lg font-bold tabular-nums text-wan">
              {plan.wan.length} <span className="font-sans text-xs font-semibold text-ink">P2P Links</span>
            </div>
            <div className="font-mono text-[11px] tabular-nums text-muted">
              {plan.wan.length * 4} IPs used · {plan.wanFree} free
            </div>
          </div>

          {/* KPI 4: Zone Breakdown */}
          <div className="flex min-w-0 flex-col justify-between rounded-lg border border-line/75 bg-surface/50 p-2.5">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-muted">Zone Breakdown</div>
            <div className="my-1 font-mono text-base font-bold tabular-nums text-ink">{plan.lan.length} LAN Subnets</div>
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 font-mono text-[11px] tabular-nums">
              <span className="inline-flex items-center gap-1 font-semibold text-emerald">
                <span className="h-2 w-2 rounded-full bg-emerald" aria-hidden="true" />
                {counts.VLSM} VLSM
              </span>
              <span className="inline-flex items-center gap-1 font-semibold text-amberx">
                <span className="h-2 w-2 rounded-full bg-amberx" aria-hidden="true" />
                {counts.FLSM} FLSM
              </span>
              <span className="inline-flex items-center gap-1 font-semibold text-wan">
                <span className="h-2 w-2 rounded-full bg-wan" aria-hidden="true" />
                {counts.WAN} WAN
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Card: CIDR Address Space Map + IPAM Table */}
      <div className="panel flex min-h-0 flex-1 flex-col overflow-hidden">
        <div className="border-b border-line p-3.5">
          <div className="mb-2.5 flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2">
              <MapPin size={15} className="text-cobalt dark:text-sky" />
              <h2 className="text-sm font-semibold tracking-tight text-ink">CIDR Address Space Map</h2>
            </div>
            <div className="ml-auto flex flex-wrap items-center gap-3 text-xs text-muted">
              <Legend c={BAR_STYLE.VLSM.bg} t="VLSM (HQ + DMZ)" />
              <Legend c={BAR_STYLE.FLSM.bg} t="FLSM (Branches)" />
              <Legend c="rgb(var(--border-line))" t="Free Space" />
            </div>
          </div>

          <div
            className="flex h-8 gap-0.5 overflow-hidden rounded-lg border border-line bg-code p-0.5"
            role="img"
            aria-label={`Address space allocation bar for ${plan.intent.lan_base_cidr}: ${e.totalLanRequired} of ${e.lanCapacity} IPs allocated across ${plan.lan.length} subnets`}
          >
            {plan.lan.map((s) => (
              <div
                key={s.network}
                title={`${s.name} · ${s.network}/${s.prefix} (${s.blockSize} IPs, Mask ${s.mask})`}
                style={{ width: `${(s.blockSize / e.lanCapacity) * 100}%`, background: BAR_STYLE[s.type].bg }}
                className={`flex min-w-0 items-center justify-center overflow-hidden rounded text-[11px] font-bold transition-opacity duration-150 hover:opacity-90 ${BAR_STYLE[s.type].text}`}
              >
                <span className="truncate px-1">{s.name}</span>
              </div>
            ))}
            {e.freeIps > 0 && (
              <div
                title={`Unallocated free space: ${e.freeIps} IPs`}
                style={{ width: `${(e.freeIps / e.lanCapacity) * 100}%` }}
                className="flex min-w-0 items-center justify-center overflow-hidden rounded bg-surface px-1 font-mono text-[11px] font-medium tabular-nums text-muted"
              >
                <span className="truncate">{e.freeIps / e.lanCapacity >= 0.16 ? `${e.freeIps} free` : ""}</span>
              </div>
            )}
          </div>

          <div className="mt-2 flex flex-wrap justify-between gap-2 font-mono text-[11px] tabular-nums text-muted">
            <span>Start: {plan.lan[0].network}</span>
            <span>
              Allocated offset: +{plan.lan[plan.lan.length - 1].networkInt - base + plan.lan[plan.lan.length - 1].blockSize} /{" "}
              {e.lanCapacity}
            </span>
          </div>
        </div>

        {/* Filter & Search Bar */}
        <div className="flex flex-wrap items-center gap-2 border-b border-line bg-surface/45 px-3.5 py-2.5">
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter by subnet type">
            {(["ALL", "VLSM", "FLSM", "WAN"] as const).map((t) => {
              const active = filterType === t;
              return (
                <button
                  key={t}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setFilterType(t)}
                  className={`focus-ring min-h-[38px] cursor-pointer touch-manipulation rounded-lg border px-2.5 py-1 font-mono text-[11px] font-semibold tabular-nums transition-colors duration-150 sm:min-h-[32px] ${
                    active
                      ? "border-cobalt bg-cobalt text-white shadow-sm"
                      : "border-line bg-card text-muted hover:border-cobalt/60 hover:text-ink"
                  }`}
                >
                  {t} ({counts[t]})
                </button>
              );
            })}
          </div>
          <div className="relative ml-auto min-w-[180px] flex-1 sm:max-w-[250px]">
            <Search size={13} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-muted" />
            <input
              id="ipam-search"
              name="ipamSearch"
              type="search"
              aria-label="Filter IPAM table"
              placeholder="Search subnet, VLAN, IP..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="input !min-h-[36px] !py-1 !pl-8 font-mono text-xs sm:!min-h-[32px]"
            />
          </div>
        </div>

        {/* Mobile Card View (< md) */}
        <div className="space-y-2.5 p-3 md:hidden">
          {rows.map((s) => {
            const rowId = `mob-${s.type}-${s.name}-${s.network}`;
            const cidr = `${s.network}/${s.prefix}`;
            return (
              <article key={rowId} className="rounded-lg border border-line bg-surface/50 p-3 text-xs">
                <div className="mb-2 flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-sm font-semibold text-ink">{s.name}</span>
                      {s.vlan !== null && (
                        <span className="rounded-md border border-line bg-card px-1.5 py-0.5 font-mono text-[11px] tabular-nums text-muted">
                          VLAN {s.vlan}
                        </span>
                      )}
                    </div>
                    <div className="mt-1 flex items-center gap-1.5 text-xs text-muted">
                      {zoneIcon(s.zone)}
                      <span>{s.zone.replace(/Zone \d: /, "")}</span>
                    </div>
                  </div>
                  <span className={`shrink-0 rounded-md border px-2 py-0.5 font-mono text-[11px] font-bold ${BADGE_CLS[s.type]}`}>
                    {s.type}
                  </span>
                </div>

                <div className="mb-2.5 flex items-center justify-between gap-2 rounded-lg border border-line bg-code px-3 py-1.5">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-muted">Network</span>
                  <button
                    type="button"
                    aria-label={`Copy ${cidr} for ${s.name}`}
                    onClick={() => void copyCell(rowId, cidr)}
                    className="focus-ring inline-flex min-h-[36px] cursor-pointer touch-manipulation items-center gap-1.5 rounded font-mono text-xs font-semibold tabular-nums text-cobalt dark:text-sky"
                  >
                    {cidr}
                    {copiedKey === rowId ? <Check size={13} className="text-emerald" /> : <Copy size={13} />}
                  </button>
                </div>

                <dl className="grid grid-cols-2 gap-x-3 gap-y-2 font-mono text-xs tabular-nums">
                  <div>
                    <dt className="font-sans text-[10px] font-semibold uppercase tracking-wider text-muted">Mask</dt>
                    <dd className="text-ink">{s.mask}</dd>
                  </div>
                  <div>
                    <dt className="font-sans text-[10px] font-semibold uppercase tracking-wider text-muted">Gateway</dt>
                    <dd className="text-ink">{s.type === "WAN" ? "—" : s.gateway}</dd>
                  </div>
                  <div>
                    <dt className="font-sans text-[10px] font-semibold uppercase tracking-wider text-muted">Usable Range</dt>
                    <dd className="text-ink">
                      {s.firstUsable} – {s.lastUsable}
                    </dd>
                  </div>
                  <div>
                    <dt className="font-sans text-[10px] font-semibold uppercase tracking-wider text-muted">Broadcast / Hosts</dt>
                    <dd className="text-ink">
                      {s.broadcast} ({s.type === "WAN" ? 2 : s.reqHosts})
                    </dd>
                  </div>
                </dl>
              </article>
            );
          })}
          {rows.length === 0 && (
            <div className="py-8 text-center text-xs text-muted">
              No subnets match &ldquo;{query}&rdquo;.{" "}
              <button
                type="button"
                onClick={() => {
                  setFilterType("ALL");
                  setQuery("");
                }}
                className="focus-ring cursor-pointer rounded font-semibold text-cobalt underline underline-offset-2 dark:text-sky"
              >
                Reset filters
              </button>
            </div>
          )}
        </div>

        {/* Desktop & Tablet IPAM Table (>= md) */}
        <div className="hidden min-h-0 flex-1 overflow-auto md:block">
          <table className="w-full min-w-[880px] border-collapse font-mono text-xs tabular-nums">
            <caption className="sr-only">Compiled IPv4 subnets, masks, wildcards, gateways, and usable IP ranges</caption>
            <thead className="sticky top-0 z-10 bg-surface text-left text-[10.5px] uppercase tracking-wider text-muted">
              <tr className="[&>th]:whitespace-nowrap [&>th]:border-b [&>th]:border-line [&>th]:px-3 [&>th]:py-2.5">
                <th aria-sort={ariaSort("zone")}>
                  <button
                    type="button"
                    onClick={() => toggleSort("zone")}
                    className="focus-ring inline-flex cursor-pointer items-center gap-0.5 whitespace-nowrap rounded font-semibold uppercase hover:text-ink"
                  >
                    Zone{sortArrow("zone")}
                  </button>
                </th>
                <th aria-sort={ariaSort("vlan")}>
                  <button
                    type="button"
                    onClick={() => toggleSort("vlan")}
                    className="focus-ring inline-flex cursor-pointer items-center gap-0.5 whitespace-nowrap rounded font-semibold uppercase hover:text-ink"
                  >
                    VLAN{sortArrow("vlan")}
                  </button>
                </th>
                <th aria-sort={ariaSort("name")}>
                  <button
                    type="button"
                    onClick={() => toggleSort("name")}
                    className="focus-ring inline-flex cursor-pointer items-center gap-0.5 whitespace-nowrap rounded font-semibold uppercase hover:text-ink"
                  >
                    Name{sortArrow("name")}
                  </button>
                </th>
                <th aria-sort={ariaSort("reqHosts")}>
                  <button
                    type="button"
                    onClick={() => toggleSort("reqHosts")}
                    className="focus-ring inline-flex cursor-pointer items-center gap-0.5 whitespace-nowrap rounded font-semibold uppercase hover:text-ink"
                  >
                    Req{sortArrow("reqHosts")}
                  </button>
                </th>
                <th aria-sort={ariaSort("network")}>
                  <button
                    type="button"
                    onClick={() => toggleSort("network")}
                    className="focus-ring inline-flex cursor-pointer items-center gap-0.5 whitespace-nowrap rounded font-semibold uppercase hover:text-ink"
                  >
                    Network/CIDR{sortArrow("network")}
                  </button>
                </th>
                <th>Mask</th>
                <th>Wildcard</th>
                <th>Gateway</th>
                <th>Usable range</th>
                <th>Broadcast</th>
                <th aria-sort={ariaSort("type")}>
                  <button
                    type="button"
                    onClick={() => toggleSort("type")}
                    className="focus-ring inline-flex cursor-pointer items-center gap-0.5 whitespace-nowrap rounded font-semibold uppercase hover:text-ink"
                  >
                    Type{sortArrow("type")}
                  </button>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((s) => {
                const rowId = `${s.type}-${s.name}-${s.network}`;
                const cidr = `${s.network}/${s.prefix}`;
                return (
                  <tr
                    key={rowId}
                    className="transition-colors duration-150 hover:bg-surface/65 [&>td]:whitespace-nowrap [&>td]:border-b [&>td]:border-line/70 [&>td]:px-3 [&>td]:py-2"
                  >
                    <td className="font-sans text-muted">
                      <span className="inline-flex items-center gap-1.5">
                        {zoneIcon(s.zone)}
                        {s.zone.replace(/Zone \d: /, "")}
                      </span>
                    </td>
                    <td>{s.vlan ?? "—"}</td>
                    <td className="font-sans font-medium text-ink">{s.name}</td>
                    <td>{s.type === "WAN" ? "2" : s.reqHosts}</td>
                    <td>
                      <button
                        type="button"
                        aria-label={`Copy ${cidr} for ${s.name}`}
                        title={`Copy ${cidr}`}
                        onClick={() => void copyCell(rowId, cidr)}
                        className="focus-ring inline-flex cursor-pointer items-center gap-1.5 rounded font-semibold text-cobalt hover:underline dark:text-sky"
                      >
                        {cidr}
                        {copiedKey === rowId ? <Check size={12} className="text-emerald" /> : <Copy size={12} className="opacity-65" />}
                      </button>
                    </td>
                    <td>{s.mask}</td>
                    <td className="text-muted">{s.wildcard}</td>
                    <td>{s.type === "WAN" ? "—" : s.gateway}</td>
                    <td>
                      {s.firstUsable} – {s.lastUsable}
                    </td>
                    <td>{s.broadcast}</td>
                    <td>
                      <span className={`inline-block rounded-md border px-2 py-0.5 font-sans text-[10.5px] font-bold ${BADGE_CLS[s.type]}`}>
                        {s.type}
                      </span>
                    </td>
                  </tr>
                );
              })}
              {rows.length === 0 && (
                <tr>
                  <td colSpan={11} className="py-8 text-center font-sans text-xs text-muted">
                    No subnets match &ldquo;{query}&rdquo;.{" "}
                    <button
                      type="button"
                      onClick={() => {
                        setFilterType("ALL");
                        setQuery("");
                      }}
                      className="focus-ring cursor-pointer rounded font-semibold text-cobalt underline underline-offset-2 dark:text-sky"
                    >
                      Reset filters
                    </button>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}

function Legend({ c, t }: { c: string; t: string }) {
  return (
    <span className="flex items-center gap-1.5">
      <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: c }} aria-hidden="true" />
      {t}
    </span>
  );
}
