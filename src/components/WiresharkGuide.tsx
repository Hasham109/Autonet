import { useState } from "react";
import { Check, Copy } from "./icons";
import type { CompiledPlan } from "../types/network";
import { serverIp } from "../engine/compiler";
import { copyText } from "../utils/export";

interface Row { proto: string; purpose: string; capture: string; display: string[] }

export default function WiresharkGuide({ plan }: { plan: CompiledPlan }) {
  const z = plan.intent.server_zone;
  const dhcp = serverIp(plan, z.dhcp_offset);
  const dns = serverIp(plan, z.dns_offset);
  const https = serverIp(plan, z.https_offset);
  const dom = plan.intent.domain_name;

  const rows: Row[] = [
    { proto: "DNS", purpose: `Resolution of ${dom} → ${https}`, capture: `udp port 53 and host ${dns}`, display: [`dns && ip.addr == ${dns}`, `dns.qry.name == "${dom}"`, `dns.a == ${https}`] },
    { proto: "HTTPS / TLS", purpose: "TLS handshake to the DMZ web server", capture: `tcp port 443 and host ${https}`, display: [`tls && ip.addr == ${https}`, "tls.handshake.type == 1", `tcp.port == 443 && ip.dst == ${https}`] },
    { proto: "DHCP (DORA)", purpose: `Discover/Offer/Request/Ack with server ${dhcp}`, capture: "udp port 67 or udp port 68", display: ["dhcp", "dhcp.option.dhcp in {1 2 3 5}", `ip.addr == ${dhcp} && dhcp`] },
    { proto: "OSPF / ICMP", purpose: plan.intent.routing_protocol === "OSPFv2" ? "Hellos, MD5 auth and reachability" : "Reachability (routing protocol is not OSPF)", capture: "ip proto 89 or icmp", display: ["ospf || icmp", "ospf.msg.hello", "ospf.auth.type == 2", `icmp && ip.addr == ${https}`] },
  ];

  const checklist = [
    "Packet Tracer: place 2911 routers and 2960 switch; add HWIC modules where a router needs >3 ports.",
    "Paste HQ-Core-SW, then each router config in CLI (enable mode) — one device at a time.",
    "Configure Server-PT devices from Server-GUI-Specs (DHCP pools, DNS A-record, HTTPS only).",
    "Set PCs to DHCP and run ipconfig /renew; verify gateway and DNS addresses.",
    "show ip ospf neighbor / show ip route on ISP-Core-A to confirm adjacencies.",
    "Enter Simulation mode, add a capture filter (DNS, TLS, DHCP, OSPF) and inspect PDUs.",
  ];
  const [done, setDone] = useState<Record<number, boolean>>({});

  return (
    <div className="mx-auto grid max-w-5xl gap-3">
      {rows.map((r) => (
        <section key={r.proto} className="rounded-lg border border-line bg-card p-3">
          <div className="mb-2 flex items-baseline gap-2">
            <h3 className="text-sm font-semibold text-emerald">{r.proto}</h3>
            <span className="text-xs text-slate-400">{r.purpose}</span>
          </div>
          <Filter label="Capture (BPF)" value={r.capture} />
          {r.display.map((d) => (
            <Filter key={d} label="Display" value={d} />
          ))}
        </section>
      ))}
      <section className="rounded-lg border border-line bg-card p-3">
        <h3 className="mb-2 text-sm font-semibold">Packet Tracer checklist</h3>
        <ul className="space-y-1 text-xs text-slate-300">
          {checklist.map((c, i) => (
            <li key={i}>
              <label className="flex items-start gap-2">
                <input type="checkbox" className="mt-0.5" checked={!!done[i]} onChange={(e) => setDone({ ...done, [i]: e.target.checked })} />
                <span className={done[i] ? "text-slate-500 line-through" : ""}>{c}</span>
              </label>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function Filter({ label, value }: { label: string; value: string }) {
  const [ok, setOk] = useState(false);
  return (
    <div className="mb-1 flex items-center gap-2">
      <span className="w-28 shrink-0 text-[10px] font-semibold uppercase tracking-wider text-slate-500">{label}</span>
      <code className="flex-1 overflow-x-auto rounded bg-canvas px-2 py-1 font-mono text-[11px] text-sky">{value}</code>
      <button className="btn" onClick={async () => { if (await copyText(value)) { setOk(true); setTimeout(() => setOk(false), 1000); } }}>
        {ok ? <Check size={12} /> : <Copy size={12} />}
      </button>
    </div>
  );
}
