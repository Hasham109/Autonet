import { useEffect, useState } from "react";
import { Check, Copy, Download, FileText, Search, Terminal } from "./icons";
import type { DeviceConfig } from "../types/network";
import { copyText, downloadText } from "../utils/export";

const KW = /\b(interface|router|ospf|rip|ip|address|encapsulation|dot1Q|shutdown|no|exit|end|enable|secret|hostname|vlan|name|switchport|mode|access|trunk|network|area|authentication|message-digest|passive-interface|default|version|auto-summary|route|helper-address|line|login|transport|input|ssh|crypto|key|generate|rsa|username|service|password-encryption|domain-name|domain-lookup|description|write|memory|configure|terminal|port-security|maximum|violation|restrict|sticky|mac-address|allowed|router-id|logging|synchronous)\b/g;

function highlight(line: string) {
  if (/^\s*[!#]/.test(line) || /^={3,}/.test(line)) return <span className="text-muted">{line}</span>;
  if (/^==/.test(line)) return <span className="font-bold text-emerald">{line}</span>;
  const parts = line.split(/(\b\d{1,3}(?:\.\d{1,3}){3}\b)/g);
  return (
    <>
      {parts.map((p, i) =>
        /^\d{1,3}(\.\d{1,3}){3}$/.test(p) ? (
          <span key={i} className="font-medium text-sky">
            {p}
          </span>
        ) : (
          <span key={i}>
            {p.split(KW).map((q, j) => (j % 2 === 1 ? <span key={j} className="font-medium text-emerald">{q}</span> : q))}
          </span>
        ),
      )}
    </>
  );
}

const ROLE_TAG: Record<DeviceConfig["kind"], { tag: string; idleCls: string; activeCls: string }> = {
  router: { tag: "R", idleCls: "bg-[#0ea5e9] text-white", activeCls: "bg-white/25 text-white" },
  switch: { tag: "SW", idleCls: "bg-[#f59e0b] text-slate-950", activeCls: "bg-[#f59e0b] text-slate-950" },
  server: { tag: "PT", idleCls: "bg-[#a855f7] text-white", activeCls: "bg-[#a855f7] text-white" },
};

export default function CliViewer({ configs }: { configs: DeviceConfig[] }) {
  const [sel, setSel] = useState("HQ-Router");
  const [copied, setCopied] = useState(false);
  const [copyMsg, setCopyMsg] = useState("");
  const [filter, setFilter] = useState("");

  useEffect(() => {
    if (configs.length && !configs.some((c) => c.name === sel)) setSel(configs[0].name);
  }, [configs, sel]);

  const cur = configs.find((c) => c.name === sel) ?? configs[0];
  const allLines = cur ? cur.content.trimEnd().split("\n") : [];
  const q = filter.trim().toLowerCase();
  const visibleLines = q
    ? allLines.map((l, idx) => ({ l, num: idx + 1 })).filter((x) => x.l.toLowerCase().includes(q))
    : allLines.map((l, idx) => ({ l, num: idx + 1 }));

  return (
    <section aria-label="Cisco IOS CLI workbench" className="panel flex h-full min-h-0 min-w-0 flex-col overflow-hidden">
      <span className="sr-only" role="status" aria-live="polite">
        {copyMsg}
      </span>

      <div className="panel-header">
        <Terminal size={15} className="text-sky" />
        <h2 className="text-sm font-semibold tracking-tight">Cisco IOS CLI Workbench</h2>
        <span className="ml-auto shrink-0 whitespace-nowrap rounded-full border border-emerald/45 bg-emerald/15 px-2.5 py-0.5 font-mono text-[10px] font-semibold text-emerald">
          2911 / 2960 IOS
        </span>
      </div>

      {/* Device Tabs Grid (horizontally swipeable strip on phones, wrapped grid on tablet/desktop) */}
      <div className="flex flex-nowrap gap-1.5 overflow-x-auto border-b border-line/70 p-3 sm:flex-wrap" role="tablist" aria-label="Device configuration scripts">
        {configs.map((c) => {
          const role = ROLE_TAG[c.kind];
          const active = c.name === cur?.name;
          return (
            <button
              key={c.name}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setSel(c.name)}
              className={`focus-ring inline-flex min-h-[38px] shrink-0 cursor-pointer touch-manipulation items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1.5 font-mono text-[10.5px] transition-colors duration-150 sm:min-h-[32px] ${
                active
                  ? "btn-blue font-semibold"
                  : "border border-line bg-surface/75 text-muted hover:border-sky/60 hover:text-ink"
              }`}
            >
              <span className={`rounded px-1 py-0.5 text-[8.5px] font-bold leading-none ${active ? role.activeCls : role.idleCls}`}>
                {role.tag}
              </span>
              {c.name}
            </button>
          );
        })}
      </div>

      {cur && (
        <>
          <div className="space-y-2 border-b border-line/70 bg-surface/30 px-3 py-2">
            <div className="flex flex-wrap items-center gap-2">
              <FileText size={13} className="text-muted" />
              <span className="font-mono text-[11px] font-semibold text-ink">{cur.filename}</span>
              <span className="font-mono text-[10.5px] tabular-nums text-muted">({allLines.length} lines)</span>
              <div className="relative ml-auto min-w-[120px] max-w-[175px] flex-1">
                <Search size={11} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-muted" />
                <input
                  id="cli-grep"
                  name="cliGrep"
                  type="search"
                  aria-label="Filter CLI lines"
                  placeholder="Grep CLI..."
                  value={filter}
                  onChange={(e) => setFilter(e.target.value)}
                  className="input !min-h-[30px] !rounded-lg !py-1 !pl-7 font-mono text-[11px]"
                />
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                className="btn min-w-[94px] !rounded-lg"
                onClick={async () => {
                  if (await copyText(cur.content)) {
                    setCopied(true);
                    setCopyMsg(`Copied ${cur.filename} to clipboard`);
                    setTimeout(() => setCopied(false), 1200);
                  }
                }}
              >
                {copied ? <Check size={12} className="text-emerald" /> : <Copy size={12} />} {copied ? "Copied" : "Copy CLI"}
              </button>
              <button type="button" aria-label={`Download ${cur.filename}`} className="btn !rounded-lg" onClick={() => downloadText(cur.filename, cur.content)}>
                <Download size={12} /> .txt
              </button>
            </div>
          </div>

          <div className="min-h-0 flex-1 p-2.5 pt-2">
            <pre
              className="h-[320px] overflow-auto rounded-xl border border-line bg-code p-2.5 font-mono text-[11px] leading-[1.6] text-ink sm:h-[380px] xl:h-full xl:min-h-[260px]"
              data-testid="cli"
            >
              {visibleLines.map(({ l, num }) => (
                <div key={num} className="flex hover:bg-surface/40">
                  <span className="mr-3 w-7 shrink-0 select-none border-r border-line/60 pr-2 text-right text-[10px] tabular-nums text-muted">
                    {num}
                  </span>
                  <span className="min-w-0 flex-1">{highlight(l) || " "}</span>
                </div>
              ))}
              {visibleLines.length === 0 && (
                <div className="py-6 text-center font-sans text-xs text-muted">
                  No matching lines for &ldquo;{filter}&rdquo;.{" "}
                  <button
                    type="button"
                    onClick={() => setFilter("")}
                    className="focus-ring cursor-pointer rounded font-semibold text-sky underline underline-offset-2"
                  >
                    Clear filter
                  </button>
                </div>
              )}
            </pre>
          </div>
        </>
      )}
    </section>
  );
}
