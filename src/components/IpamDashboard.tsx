import type { CompiledPlan, Subnet } from "../types/network";

const COLORS = { VLSM: "#10b981", FLSM: "#f59e0b", WAN: "#a855f7" } as const;

export default function IpamDashboard({ plan, stale, staleMessage }: { plan: CompiledPlan; stale: boolean; staleMessage?: string }) {
  const e = plan.efficiency;
  const base = plan.lan[0].networkInt;
  const rows: Subnet[] = [...plan.lan, ...plan.wan.map((w) => w.subnet)];
  const R = 34;
  const C = 2 * Math.PI * R;

  return (
    <section className="flex min-h-0 flex-col rounded-lg border border-line bg-card">
      <div className="flex items-center gap-2 border-b border-line p-2 text-xs font-semibold">
        IPAM &amp; Efficiency Audit
        {stale && <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] text-amberx">{staleMessage ?? "showing last valid plan"}</span>}
      </div>

      <div className="grid grid-cols-[auto_1fr] items-center gap-4 border-b border-line p-3">
        <svg width="90" height="90" viewBox="0 0 90 90" role="img" aria-label={`${e.percentSaved}% saved`}>
          <circle cx="45" cy="45" r={R} fill="none" stroke="#1e293b" strokeWidth="9" />
          <circle cx="45" cy="45" r={R} fill="none" stroke="#10b981" strokeWidth="9" strokeLinecap="round" strokeDasharray={`${(C * e.percentSaved) / 100} ${C}`} transform="rotate(-90 45 45)" />
          <text x="45" y="43" textAnchor="middle" className="fill-slate-100 font-mono text-[16px] font-bold">{e.percentSaved}%</text>
          <text x="45" y="57" textAnchor="middle" className="fill-slate-400 text-[8px]">SAVED</text>
        </svg>
        <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs">
          <Kpi k="LAN capacity" v={`${e.lanCapacity} IPs`} />
          <Kpi k="Allocated" v={`${e.totalLanRequired} IPs (${e.utilizationPct}%)`} />
          <Kpi k="Free / reserved" v={`${e.freeIps} IPs`} />
          <Kpi k="Pure FLSM would need" v={`${e.pureFlsmTotal} IPs`} />
          <Kpi k="WAN /30 links" v={`${plan.wan.length} (${plan.wanFree} IPs free)`} />
        </div>
      </div>

      <div className="border-b border-line p-3">
        <div className="mb-1 flex items-center gap-3 text-[10px] text-slate-400">
          <span className="font-semibold uppercase tracking-wider">LAN packing</span>
          <Legend c={COLORS.VLSM} t="VLSM" /> <Legend c={COLORS.FLSM} t="FLSM" /> <Legend c="#334155" t="Free" />
        </div>
        <div className="flex h-7 overflow-hidden rounded border border-line" aria-label="Packing bar">
          {plan.lan.map((s) => (
            <div key={s.network} title={`${s.name} ${s.network}/${s.prefix}`} style={{ width: `${(s.blockSize / e.lanCapacity) * 100}%`, background: COLORS[s.type] }} className="flex items-center justify-center overflow-hidden border-r border-canvas text-[9px] font-semibold text-slate-950">
              <span className="truncate px-0.5">{s.name}</span>
            </div>
          ))}
          {e.freeIps > 0 && <div style={{ width: `${(e.freeIps / e.lanCapacity) * 100}%` }} className="bg-slate-700/60" />}
        </div>
        <div className="mt-0.5 font-mono text-[9px] text-slate-500">{plan.lan[0].network} … offset +{plan.lan[plan.lan.length - 1].networkInt - base + plan.lan[plan.lan.length - 1].blockSize}</div>
      </div>

      <div className="min-h-0 flex-1 overflow-auto">
        <table className="w-full min-w-[820px] border-collapse font-mono text-[10.5px]">
          <thead className="sticky top-0 bg-card text-left text-[9px] uppercase tracking-wider text-slate-400">
            <tr className="[&>th]:border-b [&>th]:border-line [&>th]:px-2 [&>th]:py-1.5">
              <th>Zone</th><th>VLAN</th><th>Name</th><th>Req</th><th>Network/CIDR</th><th>Mask</th><th>Wildcard</th><th>Gateway</th><th>Usable range</th><th>Broadcast</th><th>Type</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((s) => (
              <tr key={`${s.type}-${s.name}-${s.network}`} className="hover:bg-line/40 [&>td]:border-b [&>td]:border-line/60 [&>td]:px-2 [&>td]:py-1 [&>td]:whitespace-nowrap">
                <td className="font-sans text-slate-400">{s.zone.replace(/Zone \d: /, "")}</td>
                <td>{s.vlan ?? "—"}</td>
                <td className="font-sans text-slate-200">{s.name}</td>
                <td>{s.type === "WAN" ? "2" : s.reqHosts}</td>
                <td className="text-sky">{s.network}/{s.prefix}</td>
                <td>{s.mask}</td>
                <td>{s.wildcard}</td>
                <td>{s.type === "WAN" ? "—" : s.gateway}</td>
                <td>{s.firstUsable} – {s.lastUsable}</td>
                <td>{s.broadcast}</td>
                <td><span className="rounded px-1.5 py-0.5 font-sans text-[9px] font-bold text-slate-950" style={{ background: COLORS[s.type] }}>{s.type}</span></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function Kpi({ k, v }: { k: string; v: string }) {
  return (
    <div>
      <div className="text-[9px] uppercase tracking-wider text-slate-500">{k}</div>
      <div className="font-mono text-slate-100">{v}</div>
    </div>
  );
}
function Legend({ c, t }: { c: string; t: string }) {
  return (
    <span className="flex items-center gap-1">
      <span className="inline-block h-2 w-2 rounded-sm" style={{ background: c }} />
      {t}
    </span>
  );
}
