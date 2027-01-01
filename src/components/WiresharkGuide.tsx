import { useState } from "react";
import { Check, Copy, Shield } from "./icons";
import type { CompiledPlan } from "../types/network";
import { serverIp } from "../engine/compiler";
import { copyText } from "../utils/export";

interface Row {
  proto: string;
  portBadge: string;
  accent: string;
  purpose: string;
  capture: string;
  display: string[];
}

export default function WiresharkGuide({ plan }: { plan: CompiledPlan }) {
  const [copiedMsg, setCopiedMsg] = useState("");
  const z = plan.intent.server_zone;
  const dhcp = serverIp(plan, z.dhcp_offset);
  const dns = serverIp(plan, z.dns_offset);
  const https = serverIp(plan, z.https_offset);
  const dom = plan.intent.domain_name;

  const rows: Row[] = [
    {
      proto: "DNS",
      portBadge: "UDP / 53",
      accent: "#38bdf8",
      purpose: `Resolution of ${dom} → ${https}`,
      capture: `udp port 53 and host ${dns}`,
      display: [`dns && ip.addr == ${dns}`, `dns.qry.name == "${dom}"`, `dns.a == ${https}`],
    },
    {
      proto: "HTTPS / TLS",
      portBadge: "TCP / 443",
      accent: "#10b981",
      purpose: "Encrypted TLS handshake to the DMZ web server",
      capture: `tcp port 443 and host ${https}`,
      display: [`tls && ip.addr == ${https}`, "tls.handshake.type == 1", `tcp.port == 443 && ip.dst == ${https}`],
    },
    {
      proto: "DHCP (DORA)",
      portBadge: "UDP / 67-68",
      accent: "#f59e0b",
      purpose: `Discover/Offer/Request/Ack relayed to server ${dhcp}`,
      capture: "udp port 67 or udp port 68",
      display: ["dhcp", "dhcp.option.dhcp in {1 2 3 5}", `ip.addr == ${dhcp} && dhcp`],
    },
    {
      proto: "OSPF / ICMP",
      portBadge: "IP Proto 89",
      accent: "#a855f7",
      purpose: plan.intent.routing_protocol === "OSPFv2" ? "Hellos, MD5 authentication & reachability" : "ICMP reachability (routing protocol is not OSPF)",
      capture: "ip proto 89 or icmp",
      display: ["ospf || icmp", "ospf.msg.hello", "ospf.auth.type == 2", `icmp && ip.addr == ${https}`],
    },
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
  const completedCount = checklist.filter((_, i) => done[i]).length;

  return (
    <div className="mx-auto grid max-w-5xl gap-3 pb-2">
      <span className="sr-only" role="status" aria-live="polite">
        {copiedMsg}
      </span>

      <div className="panel p-3.5">
        <div className="flex flex-wrap items-center gap-2">
          <Shield size={16} className="text-emerald" />
          <h2 className="text-sm font-semibold">Wireshark Capture &amp; SOC Verification Playbook</h2>
          <span className="ml-auto font-mono text-[11px] tabular-nums text-muted">
            DMZ Targets: DHCP <strong className="text-ink">{dhcp}</strong> · DNS <strong className="text-ink">{dns}</strong> · HTTPS{" "}
            <strong className="text-ink">{https}</strong>
          </span>
        </div>
      </div>

      {rows.map((r) => (
        <section key={r.proto} aria-label={`${r.proto} Wireshark filters`} className="panel overflow-hidden border-l-4" style={{ borderLeftColor: r.accent }}>
          <div className="panel-header flex-wrap">
            <h3 className="text-xs font-bold text-ink">{r.proto}</h3>
            <span className="rounded border border-line bg-code px-2 py-0.5 font-mono text-[10px] font-semibold text-sky">{r.portBadge}</span>
            <span className="text-xs text-muted">{r.purpose}</span>
          </div>
          <div className="space-y-2 p-3">
            <Filter proto={r.proto} label="Capture (BPF)" value={r.capture} badgeCls="bg-amberx/15 text-amberx" onCopied={setCopiedMsg} />
            {r.display.map((d) => (
              <Filter key={d} proto={r.proto} label="Display" value={d} badgeCls="bg-emerald/15 text-emerald" onCopied={setCopiedMsg} />
            ))}
          </div>
        </section>
      ))}

      <section aria-label="Packet Tracer deployment checklist" className="panel overflow-hidden">
        <div className="panel-header">
          <h3 className="text-xs font-semibold">Packet Tracer Deployment &amp; Verification Checklist</h3>
          <span className="ml-auto rounded-full border border-line bg-code px-2.5 py-0.5 font-mono text-[10.5px] font-semibold tabular-nums text-emerald">
            {completedCount} / {checklist.length} Verified
          </span>
        </div>
        <div className="h-1 bg-line" aria-hidden="true">
          <div className="h-full bg-emerald transition-all duration-150" style={{ width: `${(completedCount / checklist.length) * 100}%` }} />
        </div>
        <ul className="space-y-2.5 p-3.5 text-xs text-ink">
          {checklist.map((c, i) => (
            <li key={i}>
              <label htmlFor={`pt-check-${i}`} className="flex cursor-pointer items-start gap-2.5">
                <input
                  id={`pt-check-${i}`}
                  name={`pt-check-${i}`}
                  type="checkbox"
                  className="focus-ring mt-0.5 h-4 w-4 cursor-pointer accent-emerald"
                  checked={!!done[i]}
                  onChange={(e) => setDone({ ...done, [i]: e.target.checked })}
                />
                <span className={done[i] ? "text-muted line-through" : ""}>{c}</span>
              </label>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function Filter({
  proto,
  label,
  value,
  badgeCls,
  onCopied,
}: {
  proto: string;
  label: string;
  value: string;
  badgeCls: string;
  onCopied: (msg: string) => void;
}) {
  const [ok, setOk] = useState(false);
  return (
    <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:gap-2">
      <span className={`w-fit shrink-0 rounded-md px-2.5 py-1 text-center text-[10px] font-semibold uppercase tracking-wider sm:w-28 ${badgeCls}`}>
        {label}
      </span>
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <code className="min-w-0 flex-1 overflow-x-auto rounded-lg border border-line bg-code px-2.5 py-1.5 font-mono text-[11px] text-sky">
          {value}
        </code>
        <button
          type="button"
          aria-label={`Copy ${label} filter for ${proto}`}
          title={`Copy ${value}`}
          className="btn min-w-[38px] shrink-0"
          onClick={async () => {
            if (await copyText(value)) {
              setOk(true);
              onCopied(`Copied ${proto} ${label} filter to clipboard`);
              setTimeout(() => setOk(false), 1000);
            }
          }}
        >
          {ok ? <Check size={13} className="text-emerald" /> : <Copy size={13} />}
        </button>
      </div>
    </div>
  );
}
