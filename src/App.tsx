import { useState } from "react";
import { Download, FileSpreadsheet, Network, Play, Shield, Terminal, Workflow } from "./components/icons";
import { PRESETS } from "./data/presets";
import { compile } from "./engine/compiler";
import { generateConfigs } from "./engine/iosGenerator";
import { parseIntentText } from "./utils/intentImport";
import type { CompiledPlan, DeviceConfig, NetworkIntent } from "./types/network";
import IntentEditor from "./components/IntentEditor";
import IpamDashboard from "./components/IpamDashboard";
import CliViewer from "./components/CliViewer";
import TopologySim from "./components/TopologySim";
import WiresharkGuide from "./components/WiresharkGuide";
import { bundleConfigs, downloadCsv, downloadText, ipamCsv } from "./utils/export";

type Tab = "compiler" | "topology" | "wireshark";

const fmt = (i: NetworkIntent) => JSON.stringify(i, null, 2);

interface CompileState {
  plan: CompiledPlan | null;
  configs: DeviceConfig[];
  error: string | null;
}

function runCompile(intent: NetworkIntent): CompileState {
  try {
    const plan = compile(intent);
    return { plan, configs: generateConfigs(plan), error: null };
  } catch (e) {
    return { plan: null, configs: [], error: (e as Error).message };
  }
}

export default function App() {
  const [preset, setPreset] = useState("enterprise");
  const [intent, setIntent] = useState<NetworkIntent>(() => structuredClone(PRESETS.enterprise.intent));
  const [jsonText, setJsonText] = useState(() => fmt(PRESETS.enterprise.intent));
  const [jsonError, setJsonError] = useState<string | null>(null);
  const [sourceName, setSourceName] = useState("network_intent.json");
  const [tab, setTab] = useState<Tab>("compiler");
  const [compiled, setCompiled] = useState<CompileState>(() => runCompile(PRESETS.enterprise.intent));
  const [compileError, setCompileError] = useState<string | null>(null);
  const [isDirty, setIsDirty] = useState(false);
  const [flash, setFlash] = useState(false);

  const shown = compiled;

  const loadPreset = (k: string) => {
    setPreset(k);
    const i = structuredClone(PRESETS[k].intent);
    setIntent(i);
    setJsonText(fmt(i));
    setJsonError(null);
    setCompileError(null);
    setSourceName("network_intent.json");
    setIsDirty(true);
  };

  const onJson = (text: string) => {
    setJsonText(text);
    setCompileError(null);
    setIsDirty(true);
    const res = parseIntentText(text);
    if (res.ok) {
      setJsonError(null);
      setIntent(res.intent);
    } else {
      setJsonError(res.error);
    }
  };

  const onImportJson = (text: string, label: string): { ok: boolean; error?: string } => {
    const res = parseIntentText(text);
    setSourceName(label);
    setCompileError(null);
    setIsDirty(true);
    if (res.ok) {
      setIntent(res.intent);
      setJsonText(res.formatted);
      setJsonError(null);
      return { ok: true };
    }
    setJsonText(text);
    setJsonError(res.error);
    return { ok: false, error: res.error };
  };

  const onIntent = (i: NetworkIntent) => {
    setIntent(i);
    setJsonText(fmt(i));
    setJsonError(null);
    setCompileError(null);
    setIsDirty(true);
  };

  const doCompile = () => {
    const parsed = parseIntentText(jsonText);
    if (!parsed.ok) {
      setJsonError(parsed.error);
      setCompileError(parsed.error);
      return;
    }
    const next = runCompile(parsed.intent);
    if (next.error) {
      setCompileError(next.error);
      return;
    }
    setCompiled(next);
    setIntent(parsed.intent);
    setJsonError(null);
    setCompileError(null);
    setIsDirty(false);
    setFlash(true);
    setTimeout(() => setFlash(false), 700);
  };

  const tabs: { id: Tab; label: string; icon: React.ReactNode }[] = [
    { id: "compiler", label: "Compiler", icon: <Terminal size={14} /> },
    { id: "topology", label: "Topology & Failover", icon: <Workflow size={14} /> },
    { id: "wireshark", label: "Wireshark SOC Guide", icon: <Shield size={14} /> },
  ];

  return (
    <div className="flex h-full flex-col">
      <header className="flex flex-wrap items-center gap-3 border-b border-line bg-card px-4 py-2">
        <div className="flex items-center gap-2">
          <Network className="text-emerald" size={20} />
          <span className="text-sm font-bold tracking-tight">AutoNet</span>
          <span className="rounded bg-emerald/10 px-1.5 py-0.5 font-mono text-[10px] text-emerald">v2.1-STABLE</span>
        </div>
        <nav className="flex gap-1">
          {tabs.map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium ${tab === t.id ? "bg-emerald/15 text-emerald" : "text-slate-400 hover:text-slate-200"}`}
            >
              {t.icon}
              {t.label}
            </button>
          ))}
        </nav>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <select aria-label="Preset" className="input !w-auto" value={preset} onChange={(e) => loadPreset(e.target.value)}>
            {Object.entries(PRESETS).map(([k, p]) => (
              <option key={k} value={k}>
                {p.label}
              </option>
            ))}
          </select>
          {isDirty && (
            <span className="rounded bg-amber-500/20 px-2 py-1 font-mono text-[10px] font-semibold text-amberx">
              Pending changes
            </span>
          )}
          <button
            className={`btn btn-primary ${flash ? "ring-2 ring-emerald/60" : isDirty ? "ring-2 ring-amber-400/70" : ""}`}
            onClick={doCompile}
          >
            <Play size={12} /> Compile
          </button>
          <button className="btn" disabled={!shown?.plan} onClick={() => shown.plan && downloadText(`${shown.plan.intent.network_name.replace(/\W+/g, "_")}_all_configs.txt`, bundleConfigs(shown.configs))}>
            <Download size={12} /> Export All (.txt)
          </button>
          <button className="btn" disabled={!shown?.plan} onClick={() => shown?.plan && downloadCsv("ipam_matrix.csv", ipamCsv(shown.plan))}>
            <FileSpreadsheet size={12} /> IPAM (.csv)
          </button>
        </div>
      </header>

      {compileError && (
        <div role="alert" className="border-b border-red-900 bg-red-950/60 px-4 py-2 font-mono text-xs text-red-300">
          ⚠ Compilation halted: {compileError}
        </div>
      )}

      <main className="min-h-0 flex-1">
        {tab === "compiler" && (
          <div className="grid h-full grid-cols-1 gap-3 p-3 lg:grid-cols-[minmax(300px,1fr)_minmax(0,1.6fr)_minmax(300px,1.1fr)]">
            <IntentEditor intent={intent} jsonText={jsonText} jsonError={jsonError} sourceName={sourceName} onJson={onJson} onIntent={onIntent} onImportJson={onImportJson} onFormat={() => { try { setJsonText(fmt(JSON.parse(jsonText))); } catch { /* keep text */ } }} />
            {shown?.plan ? (
              <IpamDashboard
                plan={shown.plan}
                stale={isDirty || !!compileError}
                staleMessage={compileError ? "showing last valid plan" : "pending changes — click Compile"}
              />
            ) : (
              <Empty />
            )}
            <CliViewer configs={shown?.configs ?? []} />
          </div>
        )}
        {tab === "topology" && <div className="h-full overflow-auto p-3">{shown?.plan ? <TopologySim plan={shown.plan} /> : <Empty />}</div>}
        {tab === "wireshark" && <div className="h-full overflow-auto p-3">{shown?.plan ? <WiresharkGuide plan={shown.plan} /> : <Empty />}</div>}
      </main>
    </div>
  );
}

function Empty() {
  return <div className="flex items-center justify-center rounded-lg border border-line bg-card p-8 text-sm text-slate-500">Fix the intent to see compiled output.</div>;
}
