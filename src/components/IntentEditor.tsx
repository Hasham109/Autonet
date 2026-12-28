import { useEffect, useRef, useState } from "react";
import { AlertTriangle, Braces, Check, Download, Link2, Plus, SlidersHorizontal, Trash2, Upload, Wand2, X } from "./icons";
import type { NetworkIntent, RoutingProtocol } from "../types/network";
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

export default function IntentEditor({ intent, jsonText, jsonError, sourceName, onJson, onIntent, onImportJson, onFormat }: Props) {
  const [mode, setMode] = useState<"json" | "visual">("json");
  const [isDragging, setIsDragging] = useState(false);
  const [showUrlBar, setShowUrlBar] = useState(false);
  const [urlInput, setUrlInput] = useState("");
  const [fetching, setFetching] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [importNotice, setImportNotice] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const dragDepth = useRef(0);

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
      setImportNotice(`Loaded ${label} — click Compile to apply`);
      setShowUrlBar(false);
    } else {
      setImportNotice(null);
      // Switch to JSON view so the user can inspect and fix invalid uploaded JSON immediately.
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

  return (
    <section
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className="relative flex min-h-0 flex-col rounded-lg border border-line bg-card"
    >
      {isDragging && (
        <div className="pointer-events-none absolute inset-0 z-20 flex flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed border-emerald bg-canvas/90 p-4 text-center backdrop-blur-sm">
          <Upload size={28} className="text-emerald" />
          <div className="text-xs font-semibold text-emerald">Drop JSON intent file here</div>
          <div className="font-mono text-[10px] text-slate-400">Accepts .json files up to 1 MB</div>
        </div>
      )}

      <div className="flex items-center gap-1 border-b border-line p-2">
        <button onClick={() => setMode("json")} className={`btn ${mode === "json" ? "!border-emerald !text-emerald" : ""}`}>
          <Braces size={12} /> JSON
        </button>
        <button onClick={() => setMode("visual")} className={`btn ${mode === "visual" ? "!border-emerald !text-emerald" : ""}`}>
          <SlidersHorizontal size={12} /> Visual
        </button>
        <span title={sourceName} className="ml-auto max-w-[150px] truncate font-mono text-[10px] text-slate-400">
          {sourceName}
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-1.5 border-b border-line bg-canvas/40 px-2 py-1.5">
        <input
          ref={fileInputRef}
          type="file"
          accept=".json,application/json"
          aria-label="Upload JSON file"
          className="hidden"
          onChange={handleFileChange}
        />
        <button type="button" className="btn" onClick={() => fileInputRef.current?.click()}>
          <Upload size={12} /> Upload .json
        </button>
        <button
          type="button"
          aria-expanded={showUrlBar}
          className={`btn ${showUrlBar ? "!border-sky !text-sky" : ""}`}
          onClick={() => {
            setShowUrlBar((s) => !s);
            setImportError(null);
          }}
        >
          <Link2 size={12} /> From URL
        </button>
        <button type="button" className="btn ml-auto" onClick={() => downloadJson(saveFilename, intent)} title="Download current intent as JSON">
          <Download size={12} /> Save .json
        </button>
      </div>

      {showUrlBar && (
        <form onSubmit={handleUrlSubmit} className="border-b border-line bg-canvas/70 p-2">
          <div className="flex items-center gap-1.5">
            <input
              type="url"
              aria-label="Remote JSON URL"
              placeholder="https://raw.githubusercontent.com/.../intent.json"
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              className="input font-mono"
              autoFocus
            />
            <button type="submit" disabled={fetching} className="btn btn-primary shrink-0">
              {fetching ? "Fetching..." : "Fetch"}
            </button>
            <button type="button" aria-label="Close URL import" className="btn !px-1.5" onClick={() => setShowUrlBar(false)}>
              <X size={12} />
            </button>
          </div>
          <p className="mt-1 text-[10px] text-slate-500">Fetch public JSON specs (e.g., GitHub Raw, Gist, or CORS-enabled endpoints).</p>
        </form>
      )}

      {importNotice && (
        <div role="status" className="flex items-center gap-2 border-b border-emerald/40 bg-emerald/10 px-2 py-1.5 font-mono text-[11px] text-emerald">
          <Check size={13} className="shrink-0" />
          <span className="truncate">{importNotice}</span>
        </div>
      )}

      {importError && (
        <div role="alert" className="flex items-start gap-2 border-b border-red-900 bg-red-950/60 p-2 font-mono text-[11px] text-red-300">
          <AlertTriangle size={14} className="mt-0.5 shrink-0" />
          <span className="flex-1">{importError}</span>
          <button type="button" aria-label="Dismiss import error" className="text-red-300 hover:text-red-100" onClick={() => setImportError(null)}>
            <X size={12} />
          </button>
        </div>
      )}

      {jsonError && (
        <div role="alert" className="flex gap-2 border-b border-red-900 bg-red-950/60 p-2 font-mono text-[11px] text-red-300">
          <AlertTriangle size={14} className="mt-0.5 shrink-0" />
          <span>{jsonError}</span>
        </div>
      )}

      {mode === "json" ? (
        <div className="flex min-h-0 flex-1 flex-col p-2">
          <div className="mb-2 flex items-center justify-between gap-2">
            <button className="btn" onClick={onFormat}>
              <Wand2 size={12} /> Format JSON
            </button>
            <span className="font-mono text-[10px] text-slate-500">or drag &amp; drop a .json file</span>
          </div>
          <textarea
            aria-label="Network intent JSON"
            spellCheck={false}
            value={jsonText}
            onChange={(e) => {
              setImportError(null);
              onJson(e.target.value);
            }}
            className="min-h-[300px] flex-1 resize-none rounded-md border border-line bg-canvas p-2 font-mono text-[11px] leading-relaxed text-sky outline-none focus:border-emerald"
          />
        </div>
      ) : (
        <div className="flex-1 space-y-4 overflow-auto p-3">
          <div className="grid grid-cols-2 gap-2">
            <Field label="Network name"><input className="input" value={intent.network_name} onChange={(e) => set({ network_name: e.target.value })} /></Field>
            <Field label="Domain name"><input className="input" value={intent.domain_name} onChange={(e) => set({ domain_name: e.target.value })} /></Field>
            <Field label="LAN base CIDR"><input className="input font-mono" value={intent.lan_base_cidr} onChange={(e) => set({ lan_base_cidr: e.target.value })} /></Field>
            <Field label="WAN base CIDR"><input className="input font-mono" value={intent.wan_base_cidr} onChange={(e) => set({ wan_base_cidr: e.target.value })} /></Field>
            <Field label="Routing protocol">
              <select className="input" value={intent.routing_protocol} onChange={(e) => set({ routing_protocol: e.target.value as RoutingProtocol })}>
                <option value="OSPFv2">OSPFv2 (Area 0)</option>
                <option value="RIPv2">RIPv2 (Classless)</option>
                <option value="STATIC">STATIC</option>
              </select>
            </Field>
            <Field label="OSPF process / area">
              <div className="flex gap-1">
                <input className="input" type="number" min={1} value={intent.ospf_process_id} onChange={(e) => set({ ospf_process_id: num(e.target.value) })} />
                <input className="input" type="number" min={0} value={intent.ospf_area} onChange={(e) => set({ ospf_area: num(e.target.value) })} />
              </div>
            </Field>
          </div>

          <div>
            <h3 className="label">Security</h3>
            <div className="grid grid-cols-2 gap-2">
              <Field label="OSPF auth key"><input className="input font-mono" value={intent.security.ospf_auth_key} onChange={(e) => setSec({ ospf_auth_key: e.target.value })} /></Field>
              <Field label="Enable secret"><input className="input font-mono" value={intent.security.enable_secret} onChange={(e) => setSec({ enable_secret: e.target.value })} /></Field>
            </div>
            <div className="mt-2 flex gap-4 text-xs text-slate-300">
              <label className="flex items-center gap-1.5"><input type="checkbox" checked={intent.security.passive_interface_default} onChange={(e) => setSec({ passive_interface_default: e.target.checked })} /> passive-interface default</label>
              <label className="flex items-center gap-1.5"><input type="checkbox" checked={intent.security.ssh_hardening} onChange={(e) => setSec({ ssh_hardening: e.target.checked })} /> SSH hardening</label>
            </div>
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between">
              <h3 className="label !mb-0">HQ VLANs (VLSM)</h3>
              <button className="btn" onClick={() => set({ hq_vlans: [...intent.hq_vlans, { id: (Math.max(0, ...intent.hq_vlans.map((v) => v.id)) || 0) + 10, name: "New-VLAN", hosts: 10 }] })}><Plus size={12} /> Add</button>
            </div>
            <div className="space-y-1">
              {intent.hq_vlans.map((v, n) => (
                <div key={n} className="flex gap-1">
                  <input aria-label="VLAN id" className="input !w-16" type="number" value={v.id} onChange={(e) => set({ hq_vlans: intent.hq_vlans.map((x, k) => (k === n ? { ...x, id: num(e.target.value) } : x)) })} />
                  <input aria-label="VLAN name" className="input" value={v.name} onChange={(e) => set({ hq_vlans: intent.hq_vlans.map((x, k) => (k === n ? { ...x, name: e.target.value } : x)) })} />
                  <input aria-label="VLAN hosts" className="input !w-20" type="number" value={v.hosts} onChange={(e) => set({ hq_vlans: intent.hq_vlans.map((x, k) => (k === n ? { ...x, hosts: num(e.target.value) } : x)) })} />
                  <button aria-label="Remove VLAN" className="btn !px-2 hover:!border-red-500 hover:!text-red-400" onClick={() => set({ hq_vlans: intent.hq_vlans.filter((_, k) => k !== n) })}><Trash2 size={12} /></button>
                </div>
              ))}
            </div>
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between">
              <h3 className="label !mb-0">Regional branches (FLSM)</h3>
              <button className="btn" onClick={() => set({ branches: [...intent.branches, { name: `Branch${intent.branches.length + 1}`, hosts: 10 }] })}><Plus size={12} /> Add</button>
            </div>
            <div className="space-y-1">
              {intent.branches.map((b, n) => (
                <div key={n} className="flex gap-1">
                  <input aria-label="Branch name" className="input" value={b.name} onChange={(e) => set({ branches: intent.branches.map((x, k) => (k === n ? { ...x, name: e.target.value } : x)) })} />
                  <input aria-label="Branch hosts" className="input !w-20" type="number" value={b.hosts} onChange={(e) => set({ branches: intent.branches.map((x, k) => (k === n ? { ...x, hosts: num(e.target.value) } : x)) })} />
                  <button aria-label="Remove branch" className="btn !px-2 hover:!border-red-500 hover:!text-red-400" onClick={() => set({ branches: intent.branches.filter((_, k) => k !== n) })}><Trash2 size={12} /></button>
                </div>
              ))}
            </div>
          </div>

          <div>
            <h3 className="label">Server DMZ</h3>
            <div className="grid grid-cols-4 gap-2">
              <Field label="Hosts"><input className="input" type="number" value={intent.server_zone.hosts} onChange={(e) => set({ server_zone: { ...intent.server_zone, hosts: num(e.target.value) } })} /></Field>
              <Field label="DHCP .off"><input className="input" type="number" value={intent.server_zone.dhcp_offset} onChange={(e) => set({ server_zone: { ...intent.server_zone, dhcp_offset: num(e.target.value) } })} /></Field>
              <Field label="DNS .off"><input className="input" type="number" value={intent.server_zone.dns_offset} onChange={(e) => set({ server_zone: { ...intent.server_zone, dns_offset: num(e.target.value) } })} /></Field>
              <Field label="HTTPS .off"><input className="input" type="number" value={intent.server_zone.https_offset} onChange={(e) => set({ server_zone: { ...intent.server_zone, https_offset: num(e.target.value) } })} /></Field>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="label">{label}</span>
      {children}
    </label>
  );
}
