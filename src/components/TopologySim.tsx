import { useMemo, useState } from "react";
import { RotateCcw, Terminal, Workflow } from "./icons";
import type { CompiledPlan } from "../types/network";
import { shortestPath } from "../engine/pathfinder";
import { branchRouterName, serverIp } from "../engine/compiler";
import { intToIp } from "../engine/ipv4Math";
import { useReducedMotion } from "../hooks/useReducedMotion";

interface Pt {
  x: number;
  y: number;
}

export default function TopologySim({ plan }: { plan: CompiledPlan }) {
  const [cut, setCut] = useState<Record<string, boolean>>({});
  const [termTab, setTermTab] = useState<"pc" | "ios">("pc");
  const reducedMotion = useReducedMotion();

  const nb = plan.branches.length;
  const H = Math.max(470, 260 + nb * 70);

  const pos = useMemo(() => {
    const p: Record<string, Pt> = {
      "HQ-Router": { x: 110, y: 190 },
      "HQ-Core-SW": { x: 110, y: 330 },
      "ISP-Core-A": { x: 330, y: 190 },
      "ISP-Core-C": { x: 500, y: 100 },
      "ISP-Core-B": { x: 500, y: 300 },
      "Server-Router": { x: 730, y: 100 },
    };
    plan.intent.branches.forEach((b, n) => (p[branchRouterName(b.name)] = { x: 730, y: 290 + n * 70 }));
    return p;
  }, [plan]);

  const edges = plan.wan.map((w) => ({ id: w.id, a: w.a, b: w.b, up: !cut[w.id] }));
  const baseline = shortestPath(
    plan.wan.map((w) => ({ id: w.id, a: w.a, b: w.b, up: true })),
    "HQ-Router",
    "Server-Router",
  );
  const path = shortestPath(edges, "HQ-Router", "Server-Router");
  const onPath = new Set(path.edges);
  const cutCount = Object.values(cut).filter(Boolean).length;

  const toggleLink = (id: string) => setCut((c) => ({ ...c, [id]: !c[id] }));

  const status: { label: string; symbol: string; badgeCls: string; termColor: string } = !path.reachable
    ? {
        label: "UNREACHABLE",
        symbol: "✕",
        badgeCls: "border-red-700/50 bg-[#b91c1c] text-white",
        termColor: "#f87171",
      }
    : path.nodes.join() === baseline.nodes.join()
      ? {
          label: "PRIMARY OPTIMAL PATH",
          symbol: "●",
          badgeCls: "border-emerald/50 bg-[#047857] text-white",
          termColor: "#34d399",
        }
      : {
          label: `FAILOVER REROUTED VIA ${
            path.nodes
              .filter((n) => !baseline.nodes.includes(n))
              .map((n) => n.replace("ISP-Core-", "ISP-"))
              .join(", ") || "ALTERNATE PATH"
          }`,
          symbol: "▲",
          badgeCls: "border-amberx/50 bg-[#d97706] text-slate-950",
          termColor: "#fbbf24",
        };

  const pathD = path.reachable ? path.nodes.map((n, i) => `${i ? "L" : "M"}${pos[n].x},${pos[n].y}`).join(" ") : "";

  // ---------- PC Command Prompt ----------
  const vlan = plan.hqVlans[0];
  const pcIp = intToIp(vlan.networkInt + 2);
  const dns = serverIp(plan, plan.intent.server_zone.dns_offset);
  const https = serverIp(plan, plan.intent.server_zone.https_offset);
  const dom = plan.intent.domain_name;
  const hops: { ip: string; ms: number }[] = [{ ip: vlan.gateway, ms: 1 }];
  if (path.reachable) {
    path.nodes.slice(1).forEach((n, i) => {
      const l = plan.wan.find((w) => w.id === path.edges[i])!;
      hops.push({ ip: l.a === n ? l.ipA : l.ipB, ms: 2 + i * 3 });
    });
    hops.push({ ip: https, ms: 4 + path.nodes.length * 3 });
  }
  const ttl = 128 - hops.length;
  const term: string[] = [
    `C:\\> ipconfig`,
    "",
    "FastEthernet0 Connection:(default port)",
    `   IPv4 Address.........: ${pcIp}`,
    `   Subnet Mask..........: ${vlan.mask}`,
    `   Default Gateway......: ${vlan.gateway}`,
    `   DNS Server...........: ${dns}`,
    "",
    `C:\\> tracert ${dom}`,
    "",
    `Tracing route to ${dom} [${https}]`,
    "over a maximum of 30 hops:",
    "",
    ...(path.reachable
      ? [...hops.map((h, i) => `  ${String(i + 1).padStart(2)}   ${String(h.ms).padStart(3)} ms   ${h.ip}`), "", "Trace complete."]
      : [`  1   ${String(1).padStart(3)} ms   ${vlan.gateway}`, "  2     *        Request timed out.", "  3     *        Destination net unreachable.", "", "Trace aborted."]),
    "",
    `C:\\> ping ${dom}`,
    "",
    `Pinging ${https} with 32 bytes of data:`,
    "",
    ...(path.reachable
      ? [0, 1, 2, 3].map((n) => `Reply from ${https}: bytes=32 time=${hops[hops.length - 1].ms + (n === 0 ? 3 : 0)}ms TTL=${ttl}`)
      : [0, 1, 2, 3].map(() => "Request timed out.")),
    "",
    path.reachable ? "Ping statistics: Sent = 4, Received = 4, Lost = 0 (0% loss)" : "Ping statistics: Sent = 4, Received = 0, Lost = 4 (100% loss)",
  ];

  // ---------- IOS Show Output ----------
  const hqUplink = plan.wan.find((w) => w.id === "HQ-ISPA")!;
  const ispaLinks = plan.wan.filter((w) => w.a === "ISP-Core-A" || w.b === "ISP-Core-A");
  const nextHopFromHq =
    path.reachable && path.edges[0]
      ? (() => {
          const l = plan.wan.find((w) => w.id === path.edges[0])!;
          return l.a === "HQ-Router" ? l.ipB : l.ipA;
        })()
      : null;

  const iosTerm: string[] = [
    `ISP-Core-A# show ${plan.intent.routing_protocol === "OSPFv2" ? "ip ospf neighbor" : "ip interface brief"}`,
    "",
    ...(plan.intent.routing_protocol === "OSPFv2"
      ? [
          "Neighbor ID     Pri   State           Dead Time   Address         Interface",
          ...ispaLinks.map((l, idx) => {
            const peer = l.a === "ISP-Core-A" ? l.b : l.a;
            const peerIp = l.a === "ISP-Core-A" ? l.ipB : l.ipA;
            const up = !cut[l.id];
            return (
              `${idx + 1}.${idx + 1}.${idx + 1}.${idx + 1}`.padEnd(16) +
              `1     ${(up ? "FULL/  -" : "DOWN/  -").padEnd(16)}${(up ? "00:00:34" : "00:00:00").padEnd(12)}${peerIp.padEnd(16)}Gi0/${idx} (${peer})`
            );
          }),
        ]
      : ispaLinks.map((l, idx) => {
          const myIp = l.a === "ISP-Core-A" ? l.ipA : l.ipB;
          const st = cut[l.id] ? "down" : "up";
          return `GigabitEthernet0/${idx}   ${myIp.padEnd(16)} YES manual ${st}    ${st}`;
        })),
    "",
    `HQ-Router# show ip route ${plan.server.network}`,
    "",
    ...(path.reachable && nextHopFromHq
      ? [
          `Routing entry for ${plan.server.network}/${plan.server.prefix}`,
          `  Known via "${plan.intent.routing_protocol === "OSPFv2" ? `ospf ${plan.intent.ospf_process_id}` : plan.intent.routing_protocol === "RIPv2" ? "rip" : "static"}", distance ${plan.intent.routing_protocol === "OSPFv2" ? 110 : plan.intent.routing_protocol === "RIPv2" ? 120 : 1}, metric ${path.nodes.length}`,
          `  Routing Descriptor Blocks:`,
          `  * ${nextHopFromHq}, via GigabitEthernet0/1 (${hqUplink.id})`,
          `      Route path: ${path.nodes.join(" -> ")}`,
        ]
      : [
          `% Network not in table`,
          `% All WAN paths from HQ-Router to Server-Router (${plan.server.network}/${plan.server.prefix}) are DOWN.`,
        ]),
  ];

  const zoneBox = (x: number, y: number, w: number, h: number, label: string, c: string) => (
    <g>
      <rect x={x} y={y} width={w} height={h} rx="10" fill={c} fillOpacity="0.06" stroke={c} strokeOpacity="0.5" strokeDasharray="4 4" />
      <text x={x + 12} y={y + 18} fill={c} style={{ fontSize: 10, fontWeight: 700, letterSpacing: "0.04em" }}>
        {label}
      </text>
    </g>
  );

  return (
    <div className="grid grid-cols-1 gap-3.5 xl:grid-cols-[minmax(0,1.45fr)_minmax(380px,1fr)]">
      <section aria-label="4-zone network topology simulator" className="panel flex min-w-0 flex-col overflow-hidden">
        <div className="panel-header flex-wrap justify-between">
          <div className="flex min-w-0 items-start gap-2.5">
            <Workflow size={16} className="mt-0.5 shrink-0 text-cobalt dark:text-sky" />
            <div>
              <h2 className="text-sm font-semibold tracking-tight text-ink">4-Zone Mesh WAN &amp; Failover Simulator</h2>
              <p className="text-xs text-muted">Click any fiber link (/30) or toggle link controls below to test path failover</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {cutCount > 0 && (
              <span className="rounded-md border border-danger/45 bg-danger/10 px-2.5 py-1 font-mono text-[11px] font-semibold tabular-nums text-danger">
                {cutCount} link{cutCount > 1 ? "s" : ""} cut
              </span>
            )}
            <span
              role="status"
              aria-live="polite"
              className={`rounded-md border px-2.5 py-1 font-mono text-[11px] font-bold ${status.badgeCls}`}
              data-testid="path-status"
            >
              <span aria-hidden="true">{status.symbol} </span>
              {status.label}
            </span>
            <button type="button" className="btn !min-h-[34px] sm:!min-h-[30px]" onClick={() => setCut({})} disabled={cutCount === 0}>
              <RotateCcw size={12} /> Restore all
            </button>
          </div>
        </div>

        <div className="border-b border-line bg-surface/40 px-3.5 py-2 text-xs text-muted sm:hidden">
          Swipe diagram sideways to inspect all 4 zones, or tap link controls below to simulate failover.
        </div>

        <div className="noc-grid relative overflow-x-auto p-3">
          <svg
            viewBox={`0 0 865 ${H}`}
            className="w-full min-w-[560px]"
            role="img"
            aria-label={`Interactive 4-zone topology diagram. Status: ${status.label}`}
          >
            {zoneBox(20, 60, 190, 340, "ZONE 1 · CORPORATE HQ", "rgb(var(--accent-emerald))")}
            {zoneBox(250, 40, 330, 320, "ZONE 4 · ISP MESH CORE", "rgb(var(--accent-wan))")}
            {zoneBox(615, 50, 230, 120, "ZONE 3 · SERVER DMZ", "rgb(var(--accent-sky))")}
            {zoneBox(615, 230, 230, H - 250, "ZONE 2 · BRANCHES (FLSM)", "rgb(var(--accent-amber))")}

            <line x1={pos["HQ-Router"].x} y1={pos["HQ-Router"].y} x2={pos["HQ-Core-SW"].x} y2={pos["HQ-Core-SW"].y} stroke="rgb(var(--accent-emerald))" strokeWidth="2.5" />
            <text
              x={pos["HQ-Router"].x + 10}
              y={(pos["HQ-Router"].y + pos["HQ-Core-SW"].y) / 2}
              fill="rgb(var(--accent-emerald))"
              style={{ fontSize: 9.5, fontWeight: 600, fontFamily: "JetBrains Mono, monospace" }}
            >
              802.1Q Trunk
            </text>

            {plan.hqVlans.slice(0, 6).map((v, i) => (
              <text
                key={v.vlan}
                x={30 + (i % 2) * 92}
                y={374 + Math.floor(i / 2) * 11 - (plan.hqVlans.length > 4 ? 8 : 0)}
                fill="rgb(var(--text-secondary))"
                style={{ fontSize: 9, fontFamily: "JetBrains Mono, monospace" }}
              >
                VLAN {v.vlan}
              </text>
            ))}

            {plan.wan.map((w) => {
              const a = pos[w.a],
                b = pos[w.b];
              const down = Boolean(cut[w.id]);
              const active = onPath.has(w.id);
              const mx = (a.x + b.x) / 2,
                my = (a.y + b.y) / 2;
              return (
                <g
                  key={w.id}
                  tabIndex={0}
                  role="button"
                  aria-pressed={down}
                  aria-label={`WAN link ${w.id} (${w.subnet.network}/30) ${down ? "CUT" : "UP"}`}
                  data-testid={`link-${w.id}`}
                  className="svg-link cursor-pointer outline-none"
                  onClick={() => toggleLink(w.id)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      toggleLink(w.id);
                    }
                  }}
                >
                  <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="transparent" strokeWidth="22" />
                  <line
                    x1={a.x}
                    y1={a.y}
                    x2={b.x}
                    y2={b.y}
                    stroke={down ? "rgb(var(--accent-danger))" : active ? "rgb(var(--accent-emerald))" : "rgb(var(--accent-wan))"}
                    strokeWidth={active ? 3 : 2}
                    strokeDasharray={down ? "4 5" : undefined}
                    className={active ? "flow-line" : ""}
                    opacity={down ? 0.9 : active ? 1 : 0.6}
                  />
                  <rect
                    x={mx - 42}
                    y={my - 9}
                    width="84"
                    height="18"
                    rx="5"
                    fill="rgb(var(--bg-card))"
                    stroke={down ? "rgb(var(--accent-danger))" : active ? "rgb(var(--accent-emerald))" : "rgb(var(--border-line))"}
                    strokeWidth={active || down ? "1.4" : "1"}
                  />
                  <text
                    x={mx}
                    y={my + 3.5}
                    textAnchor="middle"
                    fill={down ? "rgb(var(--accent-danger))" : active ? "rgb(var(--accent-emerald))" : "rgb(var(--text-secondary))"}
                    style={{ fontSize: 9, fontWeight: 600, fontFamily: "JetBrains Mono, monospace" }}
                  >
                    {down ? "✕ CUT" : `${w.subnet.network}/30`}
                  </text>
                </g>
              );
            })}

            {path.reachable && !reducedMotion && (
              <circle r="5" fill="#ffffff" stroke="#10b981" strokeWidth="2.5">
                <animateMotion dur={`${Math.max(2, path.nodes.length)}s`} repeatCount="indefinite" path={pathD} />
              </circle>
            )}

            {Object.entries(pos).map(([n, p]) => {
              const isSw = n.endsWith("SW");
              const c = n.startsWith("ISP")
                ? "rgb(var(--accent-wan))"
                : n.startsWith("Branch")
                  ? "rgb(var(--accent-amber))"
                  : n.startsWith("Server")
                    ? "rgb(var(--accent-sky))"
                    : "rgb(var(--accent-emerald))";
              return (
                <g key={n}>
                  {isSw ? (
                    <g>
                      <rect x={p.x - 24} y={p.y - 13} width="48" height="26" rx="5" fill="rgb(var(--bg-card))" stroke={c} strokeWidth="2" />
                      <path
                        d={`M${p.x - 14} ${p.y - 4} h28 M${p.x - 14} ${p.y + 4} h28 M${p.x + 10} ${p.y - 7} l4 3 -4 3 M${p.x - 10} ${p.y + 1} l-4 3 4 3`}
                        stroke={c}
                        strokeWidth="1.5"
                        fill="none"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </g>
                  ) : (
                    <g>
                      <circle cx={p.x} cy={p.y} r="18" fill="rgb(var(--bg-card))" stroke={c} strokeWidth="2" />
                      <path
                        d={`M${p.x - 8} ${p.y} h16 M${p.x} ${p.y - 8} v16 M${p.x - 5} ${p.y - 3} l-3 3 3 3 M${p.x + 5} ${p.y - 3} l3 3 -3 3 M${p.x - 3} ${p.y - 5} l3 -3 3 3 M${p.x - 3} ${p.y + 5} l3 3 3 -3`}
                        stroke={c}
                        strokeWidth="1.4"
                        fill="none"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </g>
                  )}
                  <text
                    x={p.x}
                    y={p.y + 33}
                    textAnchor="middle"
                    fill="rgb(var(--text-primary))"
                    style={{ fontSize: 9.5, fontWeight: 600, fontFamily: "JetBrains Mono, monospace" }}
                  >
                    {n}
                  </text>
                </g>
              );
            })}
            <text x={730} y={155} textAnchor="middle" fill="rgb(var(--text-secondary))" style={{ fontSize: 9, fontFamily: "JetBrains Mono, monospace" }}>
              {`DHCP .${plan.intent.server_zone.dhcp_offset} · DNS .${plan.intent.server_zone.dns_offset} · HTTPS .${plan.intent.server_zone.https_offset}`}
            </text>
          </svg>
        </div>

        {/* Accessible Link Toggle Controls */}
        <div className="border-t border-line bg-surface/40 px-4 py-3">
          <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-muted">WAN Link Controls (Keyboard &amp; Touch Accessible)</div>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Toggle WAN links">
            {plan.wan.map((w) => {
              const down = Boolean(cut[w.id]);
              const active = onPath.has(w.id);
              return (
                <button
                  key={w.id}
                  type="button"
                  aria-pressed={down}
                  onClick={() => toggleLink(w.id)}
                  className={`focus-ring inline-flex min-h-[40px] cursor-pointer touch-manipulation items-center gap-2 rounded-lg border px-3 py-1.5 font-mono text-[11px] font-semibold transition-colors duration-150 sm:min-h-[32px] ${
                    down
                      ? "border-danger/50 bg-danger/10 text-danger"
                      : active
                        ? "border-emerald/50 bg-emerald/15 text-emerald"
                        : "border-line bg-card text-muted hover:border-cobalt/60 hover:text-ink"
                  }`}
                >
                  <span
                    className={`h-2 w-2 rounded-full ${down ? "bg-danger" : active ? "bg-emerald" : "bg-muted/60"}`}
                    aria-hidden="true"
                  />
                  <span>{w.id}</span>
                  <span className="opacity-80">{down ? "CUT" : active ? "ACTIVE" : "UP"}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Active Path Breadcrumb */}
        <div className="flex flex-wrap items-center gap-2 border-t border-line bg-surface/65 px-4 py-2.5 font-mono text-xs">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-muted">Active Path:</span>
          {path.reachable ? (
            path.nodes.map((n, i) => (
              <span key={n} className="inline-flex items-center gap-1.5">
                <span className="rounded-md border border-line bg-card px-2 py-0.5 text-[11px] font-medium text-ink">{n}</span>
                {i < path.nodes.length - 1 && (
                  <span className="text-emerald" aria-hidden="true">
                    →
                  </span>
                )}
              </span>
            ))
          ) : (
            <span className="font-semibold text-danger">No valid route from HQ-Router to Server-Router</span>
          )}
        </div>
      </section>

      <section aria-label="Simulated diagnostics terminal" className="flex min-h-0 min-w-0 flex-col overflow-hidden rounded-xl border border-line bg-terminal shadow-sm">
        <div className="flex flex-wrap items-center gap-2.5 border-b border-slate-800 bg-slate-900/90 px-3.5 py-2.5 text-xs text-slate-200">
          <Terminal size={15} className="shrink-0 text-[#34d399]" />
          <div className="flex rounded-lg border border-slate-700/80 bg-terminal p-0.5" role="tablist" aria-label="Terminal view">
            <button
              type="button"
              role="tab"
              aria-selected={termTab === "pc"}
              onClick={() => setTermTab("pc")}
              className={`focus-ring min-h-[34px] cursor-pointer rounded-md px-2.5 py-1 text-xs font-medium transition-colors duration-150 sm:min-h-[28px] ${
                termTab === "pc" ? "bg-slate-800 text-[#34d399]" : "text-slate-400 hover:text-slate-200"
              }`}
            >
              PC Command Prompt
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={termTab === "ios"}
              onClick={() => setTermTab("ios")}
              className={`focus-ring min-h-[34px] cursor-pointer rounded-md px-2.5 py-1 text-xs font-medium transition-colors duration-150 sm:min-h-[28px] ${
                termTab === "ios" ? "bg-slate-800 text-[#38bdf8]" : "text-slate-400 hover:text-slate-200"
              }`}
            >
              IOS Show Output
            </button>
          </div>
          <span className="ml-auto font-mono text-[11px] font-semibold" style={{ color: status.termColor }}>
            <span aria-hidden="true">{status.symbol} </span>
            {status.label}
          </span>
        </div>
        <pre className="h-[360px] flex-1 overflow-auto whitespace-pre-wrap break-words p-3.5 font-mono text-xs leading-relaxed text-slate-200 sm:h-auto sm:min-h-[400px]" data-testid="terminal">
          {(termTab === "pc" ? term : iosTerm).join("\n")}
        </pre>
      </section>
    </div>
  );
}
