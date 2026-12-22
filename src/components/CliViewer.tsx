import { useEffect, useState } from "react";
import { Check, Copy, Download } from "./icons";
import type { DeviceConfig } from "../types/network";
import { copyText, downloadText } from "../utils/export";

const KW = /\b(interface|router|ospf|rip|ip|address|encapsulation|dot1Q|shutdown|no|exit|end|enable|secret|hostname|vlan|name|switchport|mode|access|trunk|network|area|authentication|message-digest|passive-interface|default|version|auto-summary|route|helper-address|line|login|transport|input|ssh|crypto|key|generate|rsa|username|service|password-encryption|domain-name|domain-lookup|description|write|memory|configure|terminal|port-security|maximum|violation|restrict|sticky|mac-address|allowed|router-id|logging|synchronous)\b/g;

function highlight(line: string) {
  if (/^\s*[!#]/.test(line) || /^={3,}/.test(line)) return <span className="text-slate-500">{line}</span>;
  if (/^==/.test(line)) return <span className="font-bold text-emerald">{line}</span>;
  const parts = line.split(/(\b\d{1,3}(?:\.\d{1,3}){3}\b)/g);
  return (
    <>
      {parts.map((p, i) =>
        /^\d{1,3}(\.\d{1,3}){3}$/.test(p) ? (
          <span key={i} className="text-sky">{p}</span>
        ) : (
          <span key={i}>
            {p.split(KW).map((q, j) => (j % 2 === 1 ? <span key={j} className="text-emerald">{q}</span> : q))}
          </span>
        ),
      )}
    </>
  );
}

export default function CliViewer({ configs }: { configs: DeviceConfig[] }) {
  const [sel, setSel] = useState("HQ-Router");
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (configs.length && !configs.some((c) => c.name === sel)) setSel(configs[0].name);
  }, [configs, sel]);
  const cur = configs.find((c) => c.name === sel) ?? configs[0];

  return (
    <section className="flex min-h-0 flex-col rounded-lg border border-line bg-card">
      <div className="flex flex-wrap gap-1 border-b border-line p-2" role="tablist">
        {configs.map((c) => (
          <button key={c.name} role="tab" aria-selected={c.name === cur?.name} onClick={() => setSel(c.name)} className={`rounded px-2 py-1 font-mono text-[10px] ${c.name === cur?.name ? "bg-sky/15 text-sky" : "text-slate-400 hover:text-slate-200"}`}>
            {c.name}
          </button>
        ))}
      </div>
      {cur && (
        <>
          <div className="flex items-center gap-2 border-b border-line p-2">
            <span className="font-mono text-[11px] text-slate-400">{cur.filename}</span>
            <div className="ml-auto flex gap-1">
              <button className="btn" onClick={async () => { if (await copyText(cur.content)) { setCopied(true); setTimeout(() => setCopied(false), 1200); } }}>
                {copied ? <Check size={12} /> : <Copy size={12} />} {copied ? "Copied" : "Copy CLI"}
              </button>
              <button className="btn" onClick={() => downloadText(cur.filename, cur.content)}>
                <Download size={12} /> .txt
              </button>
            </div>
          </div>
          <pre className="min-h-0 flex-1 overflow-auto bg-canvas p-3 font-mono text-[11px] leading-relaxed text-slate-300" data-testid="cli">
            {cur.content.split("\n").map((l, i) => (
              <div key={i}>{highlight(l) || " "}</div>
            ))}
          </pre>
        </>
      )}
    </section>
  );
}
