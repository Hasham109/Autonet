import { useEffect, useId, useRef, useState } from "react";
import {
  AlertTriangle,
  Braces,
  Check,
  Download,
  Eye,
  Link2,
  Plus,
  Trash2,
  Upload,
  UploadCloud,
  Wand2,
  X,
} from "./icons";
import type { NetworkIntent, RoutingProtocol } from "../types/network";
import { blockToPrefix, nextPowerOfTwo } from "../engine/ipv4Math";
import { downloadJson } from "../utils/export";
import { fetchIntentFromUrl, validateImportFile } from "../utils/intentImport";

interface Props {
  intent: NetworkIntent;
  jsonText: string;
  jsonError: string | null;
  sourceName: string;
  onJson: (t: string) => void;
  onIntent: (i: NetworkIntent) => void;
  onImportJson: (text: string, sourceLabel: string) => { ok: boolean; error?: string };
  onFormat: () => void;
}

const JSON_TOKEN = /("(?:\\.|[^"\\])*"(?:\s*:)?|\b(?:true|false|null)\b|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?|[{}[\],])/g;

function highlightJson(text: string): React.ReactNode {
  const nodes: React.ReactNode[] = [];
  let last = 0;
  let m: RegExpExecArray | null;
  JSON_TOKEN.lastIndex = 0;
  while ((m = JSON_TOKEN.exec(text)) !== null) {
    if (m.index > last) nodes.push(text.slice(last, m.index));
    const tok = m[0];
    if (tok.startsWith('"')) {
      if (tok.endsWith(":")) {
        const quoteEnd = tok.lastIndexOf('"');
        const keyPart = tok.slice(0, quoteEnd + 1);
        const rest = tok.slice(quoteEnd + 1);
        nodes.push(
          <span key={m.index} className="text-[#0369a1] dark:text-[#bae6fd]">
            {keyPart}
          </span>,
          <span key={m.index + 0.5} className="text-muted">
            {rest}
          </span>,
        );
      } else {
        nodes.push(
          <span key={m.index} className="text-[#b45309] dark:text-[#fcd34d]">
            {tok}
          </span>,
        );
      }
    } else if (/^-?\d|true|false|null/.test(tok)) {
      nodes.push(
        <span key={m.index} className="text-[#047857] dark:text-[#38bdf8]">
          {tok}
        </span>,
      );
    } else {
      nodes.push(
        <span key={m.index} className="text-muted">
          {tok}
        </span>,
      );
    }
    last = JSON_TOKEN.lastIndex;
  }
  if (last < text.length) nodes.push(text.slice(last));
  return nodes;
}

export default function IntentEditor({ intent, jsonText, jsonError, sourceName, onJson, onIntent, onImportJson, onFormat }: Props) {
  const [mode, setMode] = useState<"json" | "visual">("json");
  const [isDragging, setIsDragging] = useState(false);
  const [showUrlBar, setShowUrlBar] = useState(false);
  const [urlInput, setUrlInput] = useState("");
  const [fetching, setFetching] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [importNotice, setImportNotice] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const gutterRef = useRef<HTMLDivElement>(null);
  const preRef = useRef<HTMLPreElement>(null);
  const dragDepth = useRef(0);
  const urlInputId = useId();
  const urlErrorId = useId();

  useEffect(() => {
    if (!importNotice) return;
    const id = setTimeout(() => setImportNotice(null), 3500);
    return () => clearTimeout(id);
  }, [importNotice]);

  const set = (patch: Partial<NetworkIntent>) => {
    setImportError(null);
    onIntent({ ...intent, ...patch });
  };
  const setSec = (patch: Partial<NetworkIntent["security"]>) => set({ security: { ...intent.security, ...patch } });
  const num = (v: string) => (v === "" ? 0 : Math.max(0, Math.floor(Number(v)) || 0));

  const applyImportedText = (text: string, label: string) => {
    const res = onImportJson(text, label);
    if (res.ok) {
      setImportError(null);
      setImportNotice(`Loaded ${label} — press Compile to apply`);
      setShowUrlBar(false);
    } else {
      setImportNotice(null);
      setMode("json");
    }
  };

  const handleFile = async (file: File) => {
    setImportError(null);
    const err = validateImportFile(file);
    if (err) {
      setImportNotice(null);
      setImportError(err);
      return;
    }
    try {
      const text = await file.text();
      applyImportedText(text, file.name);
    } catch {
      setImportError(`Could not read file "${file.name}".`);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (file) void handleFile(file);
  };

  const handleUrlSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (fetching) return;
    setImportError(null);
    setImportNotice(null);
    setFetching(true);
    const res = await fetchIntentFromUrl(urlInput);
    setFetching(false);
    if (!res.ok) {
      setImportError(res.error);
      return;
    }
    applyImportedText(res.text, res.sourceLabel);
  };

  const hasFiles = (dt: DataTransfer | null) => Boolean(dt && Array.from(dt.types).includes("Files"));

  const handleDragEnter = (e: React.DragEvent) => {
    if (!hasFiles(e.dataTransfer)) return;
    e.preventDefault();
    dragDepth.current += 1;
    setIsDragging(true);
  };

  const handleDragOver = (e: React.DragEvent) => {
    if (!hasFiles(e.dataTransfer)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "copy";
  };

  const handleDragLeave = (e: React.DragEvent) => {
    if (!hasFiles(e.dataTransfer)) return;
    e.preventDefault();
    dragDepth.current = Math.max(0, dragDepth.current - 1);
    if (dragDepth.current === 0) setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    if (!hasFiles(e.dataTransfer)) return;
    e.preventDefault();
    dragDepth.current = 0;
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) void handleFile(file);
  };

  const saveFilename = `${intent.network_name.replace(/[^A-Za-z0-9_-]+/g, "_").replace(/^_|_$/g, "") || "network_intent"}.json`;
  const lines = jsonText.split("\n");

  const maxBranchHosts = intent.branches.length ? Math.max(...intent.branches.map((b) => Math.max(1, b.hosts))) : 0;
  const flsmBlock = intent.branches.length ? Math.max(4, nextPowerOfTwo(maxBranchHosts + 2)) : 0;
  const flsmPrefix = flsmBlock ? blockToPrefix(flsmBlock) : 0;

  return (
    <section
      aria-label="Network intent specification"
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className="panel relative flex h-full min-h-0 min-w-0 flex-col overflow-hidden"
    >
      {isDragging && (
        <div className="pointer-events-none absolute inset-0 z-20 flex flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-sky bg-canvas/90 p-4 text-center backdrop-blur-sm">
          <UploadCloud size={32} className="text-sky" />
          <div className="text-xs font-semibold text-sky">Drop JSON intent file here</div>
          <div className="font-mono text-[10px] text-muted">Accepts .json files up to 1 MB</div>
        </div>
      )}

      {/* Header */}
      <div className="panel-header">
        <div className="flex items-center gap-2">
          <Braces size={15} className="text-sky" />
          <h2 className="text-sm font-semibold tracking-tight">{mode === "json" ? "JSON Input" : "Visual Builder"}</h2>
        </div>
        <button
          type="button"
          aria-label={mode === "json" ? "Switch to Visual Builder" : "Switch to JSON Input"}
          onClick={() => setMode((m) => (m === "json" ? "visual" : "json"))}
          className="focus-ring ml-auto inline-flex min-h-[30px] cursor-pointer items-center gap-1.5 rounded-full border border-emerald/45 bg-emerald/15 px-3 py-1 text-[11px] font-semibold text-emerald transition-colors duration-150 hover:bg-emerald/25"
        >
          {mode === "json" ? <Eye size={12} /> : <Braces size={12} />}
          {mode === "json" ? "Visual" : "JSON"}
        </button>
      </div>

      {/* Upload / URL / Dropzone / Save controls */}
      <div className="space-y-2 border-b border-line/70 p-3">
        <input
          ref={fileInputRef}
          id="intent-file-upload"
          name="intentFile"
          type="file"
          accept=".json,application/json"
          aria-label="Upload JSON file"
          className="hidden"
          onChange={handleFileChange}
        />
        <div className="grid grid-cols-2 gap-2">
          <button type="button" className="btn btn-blue !rounded-xl !py-2 font-semibold" onClick={() => fileInputRef.current?.click()}>
            <Upload size={13} /> Upload .json
          </button>
          <button
            type="button"
            aria-expanded={showUrlBar}
            className={`btn !rounded-xl !py-2 ${showUrlBar ? "!border-sky !text-sky" : ""}`}
            onClick={() => {
              setShowUrlBar((s) => !s);
              setImportError(null);
            }}
          >
            <Link2 size={13} /> From URL
          </button>
        </div>

        {showUrlBar && (
          <form onSubmit={handleUrlSubmit} className="rounded-xl border border-line bg-code/85 p-2.5">
            <label htmlFor={urlInputId} className="label">
              Remote JSON URL
            </label>
            <div className="flex items-center gap-1.5">
              <input
                id={urlInputId}
                name="remoteIntentUrl"
                type="url"
                placeholder="https://raw.githubusercontent.com/.../intent.json"
                value={urlInput}
                aria-invalid={!!importError}
                aria-describedby={importError ? urlErrorId : undefined}
                onChange={(e) => setUrlInput(e.target.value)}
                className="input font-mono"
                autoFocus
              />
              <button type="submit" disabled={fetching} className="btn btn-primary shrink-0">
                {fetching ? "Fetching..." : "Fetch"}
              </button>
              <button type="button" aria-label="Close URL import" className="btn !px-2" onClick={() => setShowUrlBar(false)}>
                <X size={13} />
              </button>
            </div>
            <p className="mt-1 text-[10.5px] text-muted">Fetch public JSON specs (GitHub Raw, Gist, or CORS-enabled URLs).</p>
          </form>
        )}

        {mode === "json" && (
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-line bg-surface/40 px-3 py-3 text-center">
            <UploadCloud size={22} className="mb-1 text-sky" />
            <div className="hidden text-xs font-medium text-ink sm:block">Drag &amp; drop your JSON file here</div>
            <div className="text-xs font-medium text-ink sm:hidden">Select a .json file from your device</div>
            <div className="mt-0.5 text-[11px] text-muted">
              <span className="hidden sm:inline">or </span>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="focus-ring cursor-pointer touch-manipulation rounded px-1 py-0.5 font-semibold text-sky underline underline-offset-2 hover:brightness-110"
              >
                {mode === "json" ? "click to browse" : "browse files"}
              </button>
            </div>
          </div>
        )}

        <div className="flex items-center justify-center gap-2">
          <button
            type="button"
            className="btn !rounded-xl !px-5 !py-2"
            onClick={() => downloadJson(saveFilename, intent)}
            title="Download current intent as JSON"
          >
            <Download size={13} /> Save .json
          </button>
          {mode === "json" && (
            <button type="button" className="btn !rounded-xl !px-3.5 !py-2" onClick={onFormat} title="Format JSON">
              <Wand2 size={12} /> Format
            </button>
          )}
        </div>
      </div>

      {importNotice && (
        <div role="status" aria-live="polite" className="flex items-center gap-2 border-b border-emerald/35 bg-emerald/10 px-3 py-1.5 font-mono text-[11px] text-emerald">
          <Check size={13} className="shrink-0" />
          <span className="truncate">{importNotice}</span>
        </div>
      )}

      {importError && (
        <div id={urlErrorId} role="alert" className="flex items-start gap-2 border-b border-red-500/35 bg-red-500/10 p-2.5 font-mono text-[11px] text-red-700 dark:text-red-300">
          <AlertTriangle size={14} className="mt-0.5 shrink-0" />
          <span className="flex-1">{importError}</span>
          <button type="button" aria-label="Dismiss import error" className="focus-ring rounded p-1 hover:opacity-75" onClick={() => setImportError(null)}>
            <X size={13} />
          </button>
        </div>
      )}

      {jsonError && (
        <div role="alert" className="flex gap-2 border-b border-red-500/35 bg-red-500/10 p-2.5 font-mono text-[11px] text-red-700 dark:text-red-300">
          <AlertTriangle size={14} className="mt-0.5 shrink-0" />
          <span>{jsonError}</span>
        </div>
      )}

      {mode === "json" ? (
        <div className="flex min-h-0 flex-1 flex-col p-3 pt-2">
          <div className="mb-2 flex items-center justify-center gap-2 text-[11px] text-muted">
            <span className="truncate font-mono" title={sourceName}>
              {sourceName !== "network_intent.json" ? `${sourceName} · ` : "Format: JSON · Supports: "}
              {lines.length} lines
            </span>
          </div>
          <div className="flex h-[270px] overflow-hidden rounded-xl border border-line bg-code xl:h-auto xl:min-h-[240px] xl:flex-1">
            <div
              ref={gutterRef}
              aria-hidden="true"
              className="w-8 shrink-0 select-none overflow-hidden border-r border-line/60 py-2.5 pr-2 text-right font-mono text-[11px] leading-[1.6] tabular-nums text-muted"
            >
              {lines.map((_, idx) => (
                <div key={idx}>{idx + 1}</div>
              ))}
            </div>
            <div className="relative min-w-0 flex-1 overflow-hidden">
              <pre
                ref={preRef}
                aria-hidden="true"
                className="pointer-events-none h-full w-full overflow-hidden whitespace-pre px-2.5 py-2.5 font-mono text-[11px] leading-[1.6]"
              >
                {highlightJson(jsonText)}
                {jsonText.endsWith("\n") ? " " : ""}
              </pre>
              <textarea
                id="intent-json-editor"
                name="intentJson"
                aria-label="Network intent JSON"
                spellCheck={false}
                wrap="off"
                value={jsonText}
                onScroll={(e) => {
                  const el = e.currentTarget;
                  if (gutterRef.current) gutterRef.current.scrollTop = el.scrollTop;
                  if (preRef.current) {
                    preRef.current.scrollTop = el.scrollTop;
                    preRef.current.scrollLeft = el.scrollLeft;
                  }
                }}
                onChange={(e) => {
                  setImportError(null);
                  onJson(e.target.value);
                }}
                className="absolute inset-0 h-full w-full resize-none overflow-auto whitespace-pre bg-transparent px-2.5 py-2.5 font-mono text-[11px] leading-[1.6] text-transparent caret-sky selection:bg-sky/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-sky"
              />
            </div>
          </div>
        </div>
      ) : (
        <div className="flex-1 space-y-3 overflow-auto p-3">
          <div className="rounded-xl border border-line bg-surface/50 p-2.5">
            <h3 className="label !mb-2">Identity &amp; Base Addressing</h3>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <Field id="field-network-name" name="network_name" label="Network name"><input id="field-network-name" name="network_name" className="input" value={intent.network_name} onChange={(e) => set({ network_name: e.target.value })} /></Field>
              <Field id="field-domain-name" name="domain_name" label="Domain name"><input id="field-domain-name" name="domain_name" className="input" value={intent.domain_name} onChange={(e) => set({ domain_name: e.target.value })} /></Field>
              <Field id="field-lan-cidr" name="lan_base_cidr" label="LAN base CIDR"><input id="field-lan-cidr" name="lan_base_cidr" className="input font-mono" value={intent.lan_base_cidr} onChange={(e) => set({ lan_base_cidr: e.target.value })} /></Field>
              <Field id="field-wan-cidr" name="wan_base_cidr" label="WAN base CIDR"><input id="field-wan-cidr" name="wan_base_cidr" className="input font-mono" value={intent.wan_base_cidr} onChange={(e) => set({ wan_base_cidr: e.target.value })} /></Field>
            </div>
          </div>

          <div className="rounded-xl border border-line bg-surface/50 p-2.5">
            <h3 className="label !mb-2">Routing Engine &amp; Hardening</h3>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <Field id="field-routing-protocol" name="routing_protocol" label="Routing protocol">
                <select id="field-routing-protocol" name="routing_protocol" className="input cursor-pointer" value={intent.routing_protocol} onChange={(e) => set({ routing_protocol: e.target.value as RoutingProtocol })}>
                  <option value="OSPFv2">OSPFv2 (Area 0)</option>
                  <option value="RIPv2">RIPv2 (Classless)</option>
                  <option value="STATIC">STATIC</option>
                </select>
              </Field>
              <Field id="field-ospf-process" name="ospf_process_id" label="OSPF process / area">
                <div className="flex gap-1.5">
                  <input id="field-ospf-process" name="ospf_process_id" aria-label="OSPF process ID" className="input font-mono" type="number" min={1} value={intent.ospf_process_id} onChange={(e) => set({ ospf_process_id: num(e.target.value) })} />
                  <input id="field-ospf-area" name="ospf_area" aria-label="OSPF area ID" className="input font-mono" type="number" min={0} value={intent.ospf_area} onChange={(e) => set({ ospf_area: num(e.target.value) })} />
                </div>
              </Field>
              <Field id="field-ospf-key" name="ospf_auth_key" label="OSPF MD5 key"><input id="field-ospf-key" name="ospf_auth_key" className="input font-mono" value={intent.security.ospf_auth_key} onChange={(e) => setSec({ ospf_auth_key: e.target.value })} /></Field>
              <Field id="field-enable-secret" name="enable_secret" label="Enable secret"><input id="field-enable-secret" name="enable_secret" className="input font-mono" value={intent.security.enable_secret} onChange={(e) => setSec({ enable_secret: e.target.value })} /></Field>
            </div>
            <div className="mt-2.5 flex flex-wrap gap-4 text-xs text-ink">
              <label htmlFor="field-passive-default" className="flex cursor-pointer items-center gap-2">
                <input id="field-passive-default" name="passive_interface_default" type="checkbox" className="h-4 w-4 accent-sky" checked={intent.security.passive_interface_default} onChange={(e) => setSec({ passive_interface_default: e.target.checked })} />
                passive-interface default
              </label>
              <label htmlFor="field-ssh-hardening" className="flex cursor-pointer items-center gap-2">
                <input id="field-ssh-hardening" name="ssh_hardening" type="checkbox" className="h-4 w-4 accent-sky" checked={intent.security.ssh_hardening} onChange={(e) => setSec({ ssh_hardening: e.target.checked })} />
                SSHv2 hardening
              </label>
            </div>
          </div>

          <div className="rounded-xl border border-line bg-surface/50 p-2.5">
            <div className="mb-2 flex items-center justify-between gap-2">
              <h3 className="label !mb-0">Zone 1 · HQ VLANs (VLSM)</h3>
              <button
                type="button"
                className="btn !min-h-[30px] shrink-0 whitespace-nowrap"
                onClick={() =>
                  set({
                    hq_vlans: [
                      ...intent.hq_vlans,
                      { id: (Math.max(0, ...intent.hq_vlans.map((v) => v.id)) || 0) + 10, name: "New-VLAN", hosts: 10 },
                    ],
                  })
                }
              >
                <Plus size={12} /> Add VLAN
              </button>
            </div>
            <div className="mb-1 grid grid-cols-[56px_1fr_64px_40px] gap-1.5 px-0.5 text-[10px] font-semibold uppercase tracking-wider text-muted sm:grid-cols-[56px_1fr_64px_auto_34px]">
              <span>ID</span>
              <span>Name</span>
              <span>Hosts</span>
              <span className="hidden sm:inline">CIDR</span>
              <span className="sr-only">Actions</span>
            </div>
            <div className="space-y-1.5">
              {intent.hq_vlans.map((v, n) => {
                const blk = Math.max(4, nextPowerOfTwo(Math.max(1, v.hosts) + 2));
                const pfx = blockToPrefix(blk);
                return (
                  <div key={n} className="grid grid-cols-[56px_1fr_64px_40px] items-center gap-1.5 sm:grid-cols-[56px_1fr_64px_auto_34px]">
                    <input id={`vlan-id-${n}`} name={`vlan-id-${n}`} aria-label={`VLAN ${n + 1} ID`} className="input font-mono tabular-nums" type="number" value={v.id} onChange={(e) => set({ hq_vlans: intent.hq_vlans.map((x, k) => (k === n ? { ...x, id: num(e.target.value) } : x)) })} />
                    <input id={`vlan-name-${n}`} name={`vlan-name-${n}`} aria-label={`VLAN ${n + 1} Name`} className="input" value={v.name} onChange={(e) => set({ hq_vlans: intent.hq_vlans.map((x, k) => (k === n ? { ...x, name: e.target.value } : x)) })} />
                    <input id={`vlan-hosts-${n}`} name={`vlan-hosts-${n}`} aria-label={`VLAN ${n + 1} Hosts`} className="input font-mono tabular-nums" type="number" value={v.hosts} onChange={(e) => set({ hq_vlans: intent.hq_vlans.map((x, k) => (k === n ? { ...x, hosts: num(e.target.value) } : x)) })} />
                    <span className="hidden shrink-0 rounded bg-emerald/15 px-1.5 py-1 font-mono text-[10px] font-semibold tabular-nums text-emerald sm:inline">
                      /{pfx}
                    </span>
                    <button type="button" aria-label={`Remove VLAN ${v.name}`} className="btn !px-0 hover:!border-red-500 hover:!text-red-500" onClick={() => set({ hq_vlans: intent.hq_vlans.filter((_, k) => k !== n) })}>
                      <Trash2 size={13} />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="rounded-xl border border-line bg-surface/50 p-2.5">
            <div className="mb-2 flex items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <h3 className="label !mb-0">Zone 2 · Branches (FLSM)</h3>
                {flsmBlock > 0 && (
                  <span className="whitespace-nowrap rounded bg-amberx/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums text-amberx">
                    /{flsmPrefix} · {flsmBlock} IPs ea
                  </span>
                )}
              </div>
              <button type="button" className="btn !min-h-[30px] shrink-0 whitespace-nowrap" onClick={() => set({ branches: [...intent.branches, { name: `Branch${intent.branches.length + 1}`, hosts: 10 }] })}>
                <Plus size={12} /> Add Branch
              </button>
            </div>
            {intent.branches.length > 0 && (
              <div className="mb-1 grid grid-cols-[1fr_76px_40px] gap-1.5 px-0.5 text-[10px] font-semibold uppercase tracking-wider text-muted sm:grid-cols-[1fr_76px_34px]">
                <span>Site Name</span>
                <span>Hosts</span>
                <span className="sr-only">Actions</span>
              </div>
            )}
            <div className="space-y-1.5">
              {intent.branches.map((b, n) => (
                <div key={n} className="grid grid-cols-[1fr_76px_40px] items-center gap-1.5 sm:grid-cols-[1fr_76px_34px]">
                  <input id={`branch-name-${n}`} name={`branch-name-${n}`} aria-label={`Branch ${n + 1} Name`} className="input" value={b.name} onChange={(e) => set({ branches: intent.branches.map((x, k) => (k === n ? { ...x, name: e.target.value } : x)) })} />
                  <input id={`branch-hosts-${n}`} name={`branch-hosts-${n}`} aria-label={`Branch ${n + 1} Hosts`} className="input font-mono tabular-nums" type="number" value={b.hosts} onChange={(e) => set({ branches: intent.branches.map((x, k) => (k === n ? { ...x, hosts: num(e.target.value) } : x)) })} />
                  <button type="button" aria-label={`Remove branch ${b.name}`} className="btn !px-0 hover:!border-red-500 hover:!text-red-500" onClick={() => set({ branches: intent.branches.filter((_, k) => k !== n) })}>
                    <Trash2 size={13} />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-line bg-surface/50 p-2.5">
            <h3 className="label !mb-2">Zone 3 · Server DMZ Offsets</h3>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <Field id="field-srv-hosts" name="srv_hosts" label="Hosts"><input id="field-srv-hosts" name="srv_hosts" className="input font-mono tabular-nums" type="number" value={intent.server_zone.hosts} onChange={(e) => set({ server_zone: { ...intent.server_zone, hosts: num(e.target.value) } })} /></Field>
              <Field id="field-srv-dhcp" name="srv_dhcp" label="DHCP .off"><input id="field-srv-dhcp" name="srv_dhcp" className="input font-mono tabular-nums" type="number" value={intent.server_zone.dhcp_offset} onChange={(e) => set({ server_zone: { ...intent.server_zone, dhcp_offset: num(e.target.value) } })} /></Field>
              <Field id="field-srv-dns" name="srv_dns" label="DNS .off"><input id="field-srv-dns" name="srv_dns" className="input font-mono tabular-nums" type="number" value={intent.server_zone.dns_offset} onChange={(e) => set({ server_zone: { ...intent.server_zone, dns_offset: num(e.target.value) } })} /></Field>
              <Field id="field-srv-https" name="srv_https" label="HTTPS .off"><input id="field-srv-https" name="srv_https" className="input font-mono tabular-nums" type="number" value={intent.server_zone.https_offset} onChange={(e) => set({ server_zone: { ...intent.server_zone, https_offset: num(e.target.value) } })} /></Field>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

function Field({ id, label, children }: { id?: string; name?: string; label: string; children: React.ReactNode }) {
  return (
    <label htmlFor={id} className="block">
      <span className="label">{label}</span>
      {children}
    </label>
  );
}
