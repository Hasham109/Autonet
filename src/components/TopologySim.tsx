import { useMemo, useState } from "react";
import { RotateCcw } from "./icons";
import type { CompiledPlan } from "../types/network";
import { shortestPath } from "../engine/pathfinder";
import { branchRouterName, serverIp } from "../engine/compiler";
import { intToIp } from "../engine/ipv4Math";

interface Pt { x: number; y: number }

export default function TopologySim({ plan }: { plan: CompiledPlan }) {
  const [cut, setCut] = useState<Record<string, boolean>>({});
  const nb = plan.branches.length;
  const H = Math.max(470, 260 + nb * 70);

  const pos = useMemo(() => {
    const p: Record<string, Pt> = {
      "HQ-Router": { x: 110, y: 190 },
      "HQ-Core-SW": { x: 110, y: 330 },
      "ISP-Core-A": { x: 330, y: 190 },
      "ISP-Core-C": { x: 500, y: 100 },
      "ISP-Core-B": { x: 500, y: 300 },
      "Server-Router": { x: 700, y: 100 },
    };
    plan.intent.branches.forEach((b, n) => (p[branchRouterName(b.name)] = { x: 700, y: 290 + n * 70 }));
    return p;
  }, [plan]);

  const edges = plan.wan.map((w) => ({ id: w.id, a: w.a, b: w.b, up: !cut[w.id] }));
  const baseline = shortestPath(plan.wan.map((w) => ({ id: w.id, a: w.a, b: w.b, up: true })), "HQ-Router", "Server-Router");
  const path = shortestPath(edges, "HQ-Router", "Server-Router");
  const onPath = new Set(path.edges);

  const status: { label: string; color: string } = !path.reachable
    ? { label: "UNREACHABLE", color: "#ef4444" }
    : path.nodes.join() === baseline.nodes.join()
      ? { label: "PRIMARY OPTIMAL PATH", color: "#10b981" }
      : { label: `FAILOVER REROUTED VIA ${path.nodes.filter((n) => !baseline.nodes.includes(n)).map((n) => n.replace("ISP-Core-", "ISP-")).join(", ") || "ALTERNATE PATH"}`, color: "#f59e0b" };

  const pathD = path.reachable ? path.nodes.map((n, i) => `${i ? "L" : "M"}${pos[n].x},${pos[n].y}`).join(" ") : "";

  // ---------- terminal ----------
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

  const zoneBox = (x: number, y: number, w: number, h: number, label: string, c: string) => (
    <g>
      <rect x={x} y={y} width={w} height={h} rx="10" fill={c} fillOpacity="0.05" stroke={c} strokeOpacity="0.5" strokeDasharray="4 4" />
      <text x={x + 10} y={y + 16} fill={c} className="text-[10px] font-bold" style={{ fontSize: 10, fontWeight: 700 }}>{label}</text>
    </g>
  );

  return (
    <div className="grid gap-3 xl:grid-cols-[minmax(0,1.5fr)_minmax(340px,1fr)]">
      <section className="rounded-lg border border-line bg-card p-3">
        <div className="mb-2 flex flex-wrap items-center gap-2">
          <h2 className="text-xs font-semibold">4-Zone Topology — click a fiber link to cut / restore it</h2>
          <span className="ml-auto rounded px-2 py-1 font-mono text-[10px] font-bold text-slate-950" style={{ background: status.color }} data-testid="path-status">{status.label}</span>
          <button className="btn" onClick={() => setCut({})}><RotateCcw size={12} /> Restore all</button>
        </div>
        <svg viewBox={`0 0 820 ${H}`} className="w-full" role="img" aria-label="Network topology">
          {zoneBox(20, 60, 190, 340, "ZONE 1 · CORPORATE HQ", "#10b981")}
          {zoneBox(250, 40, 330, 320, "ZONE 4 · ISP MESH CORE", "#a855f7")}
          {zoneBox(630, 50, 180, 120, "ZONE 3 · SERVER DMZ", "#38bdf8")}
          {zoneBox(630, 230, 180, H - 250, "ZONE 2 · BRANCHES (FLSM)", "#f59e0b")}

          <line x1={pos["HQ-Router"].x} y1={pos["HQ-Router"].y} x2={pos["HQ-Core-SW"].x} y2={pos["HQ-Core-SW"].y} stroke="#10b981" strokeWidth="2" />
          {plan.hqVlans.slice(0, 4).map((v, i) => (
            <text key={v.vlan} x={30} y={370 + i * 0 + 0} fill="#94a3b8" style={{ fontSize: 8 }} transform={`translate(${i % 2 ? 95 : 0},${Math.floor(i / 2) * 11 - 14})`}>VLAN{v.vlan}</text>
          ))}

          {plan.wan.map((w) => {
            const a = pos[w.a], b = pos[w.b];
            const down = cut[w.id];
            const active = onPath.has(w.id);
            const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
            return (
              <g key={w.id} className="cursor-pointer" onClick={() => setCut((c) => ({ ...c, [w.id]: !c[w.id] }))} role="button" aria-label={`WAN link ${w.id} ${down ? "CUT" : "UP"}`} data-testid={`link-${w.id}`}>
                <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="transparent" strokeWidth="18" />
                <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={down ? "#ef4444" : active ? "#10b981" : "#a855f7"} strokeWidth={active ? 3 : 2} strokeDasharray={down ? "3 5" : undefined} className={active ? "flow-line" : ""} opacity={down ? 0.9 : active ? 1 : 0.6} />
                <rect x={mx - 36} y={my - 8} width="72" height="14" rx="3" fill="#0b1120" stroke={down ? "#ef4444" : "#1e293b"} />
                <text x={mx} y={my + 2} textAnchor="middle" fill={down ? "#f87171" : "#c4b5fd"} style={{ fontSize: 8, fontFamily: "JetBrains Mono, monospace" }}>{down ? "✂ CUT" : w.subnet.network + "/30"}</text>
              </g>
            );
          })}

          {path.reachable && (
            <circle r="5" fill="#fff" stroke="#10b981" strokeWidth="2">
              <animateMotion dur={`${Math.max(2, path.nodes.length)}s`} repeatCount="indefinite" path={pathD} />
            </circle>
          )}

          {Object.entries(pos).map(([n, p]) => {
            const isSw = n.endsWith("SW");
            const c = n.startsWith("ISP") ? "#a855f7" : n.startsWith("Branch") ? "#f59e0b" : n.startsWith("Server") ? "#38bdf8" : "#10b981";
            return (
              <g key={n}>
                {isSw ? <rect x={p.x - 24} y={p.y - 12} width="48" height="24" rx="4" fill="#111827" stroke={c} strokeWidth="2" /> : <circle cx={p.x} cy={p.y} r="17" fill="#111827" stroke={c} strokeWidth="2" />}
                <text x={p.x} y={p.y + 3} textAnchor="middle" fill={c} style={{ fontSize: 8, fontWeight: 700 }}>{isSw ? "SW" : "R"}</text>
                <text x={p.x} y={p.y + 31} textAnchor="middle" fill="#e2e8f0" style={{ fontSize: 9, fontFamily: "JetBrains Mono, monospace" }}>{n}</text>
              </g>
            );
          })}
          <text x={700} y={152} textAnchor="middle" fill="#94a3b8" style={{ fontSize: 8, fontFamily: "JetBrains Mono, monospace" }}>{`DHCP .${plan.intent.server_zone.dhcp_offset} DNS .${plan.intent.server_zone.dns_offset} HTTPS .${plan.intent.server_zone.https_offset}`}</text>
        </svg>
      </section>

      <section className="flex min-h-0 flex-col overflow-hidden rounded-lg border border-line bg-black">
        <div className="flex items-center gap-2 border-b border-line bg-card px-3 py-1.5 text-xs">
          <span className="font-semibold">Packet Tracer · PC Command Prompt</span>
          <span className="ml-auto font-mono text-[10px]" style={{ color: status.color }}>● {status.label}</span>
        </div>
        <pre className="min-h-[420px] flex-1 overflow-auto p-3 font-mono text-[11px] leading-relaxed text-slate-200" data-testid="terminal">{term.join("\n")}</pre>
      </section>
    </div>
  );
}
