import { useCallback, useEffect, useState } from "react";
import {
  Building2,
  Code2,
  Download,
  FileSpreadsheet,
  Moon,
  Play,
  Shield,
  ShieldLock,
  Sun,
  Workflow,
} from "./components/icons";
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
type Theme = "dark" | "light";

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
  const [theme, setTheme] = useState<Theme>(() => {
    try {
      const saved = localStorage.getItem("autonet_theme");
      if (saved === "light" || saved === "dark") return saved;
      return document.documentElement.getAttribute("data-theme") === "light" ? "light" : "dark";
    } catch {
      return "dark";
    }
  });

  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
    document.documentElement.setAttribute("data-theme", theme);
    try {
      localStorage.setItem("autonet_theme", theme);
    } catch {
      /* ignore storage errors */
    }
  }, [theme]);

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
  const [liveStatus, setLiveStatus] = useState("");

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
    setLiveStatus(`Loaded preset ${PRESETS[k].label} as draft. Press Compile to apply.`);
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
      setLiveStatus(`Imported ${label}. Press Compile to apply.`);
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

  const doCompile = useCallback(() => {
    const parsed = parseIntentText(jsonText);
    if (!parsed.ok) {
      setJsonError(parsed.error);
      setCompileError(parsed.error);
      setLiveStatus(`Compilation failed: ${parsed.error}`);
      return;
    }
    const next = runCompile(parsed.intent);
    if (next.error || !next.plan) {
      setCompileError(next.error ?? "Compilation failed.");
      setLiveStatus(`Compilation halted: ${next.error}`);
      return;
    }
    setCompiled(next);
    setIntent(parsed.intent);
    setJsonError(null);
    setCompileError(null);
    setIsDirty(false);
    setFlash(true);
    setLiveStatus(
      `Compiled ${next.plan.intent.network_name}: ${next.plan.lan.length} LAN subnets, ${next.plan.wan.length} WAN links, ${next.configs.length} device scripts.`,
    );
    setTimeout(() => setFlash(false), 700);
  }, [jsonText]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.isComposing || e.keyCode === 229) return;
      if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
        e.preventDefault();
        doCompile();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [doCompile]);

  const tabs: { id: Tab; label: string; shortLabel: string; subtitle: string; icon: React.ReactNode }[] = [
    {
      id: "compiler",
      label: "Compiler Workspace",
      shortLabel: "Compiler",
      subtitle: "Intent specification, VLSM/FLSM IPAM matrix & Cisco IOS generation",
      icon: <Code2 size={16} />,
    },
    {
      id: "topology",
      label: "Topology & Failover",
      shortLabel: "Topology",
      subtitle: "Interactive 4-zone mesh WAN pathing and live diagnostics",
      icon: <Workflow size={16} />,
    },
    {
      id: "wireshark",
      label: "Wireshark SOC Guide",
      shortLabel: "SOC Guide",
      subtitle: "Packet capture filters and Packet Tracer deployment verification",
      icon: <Shield size={16} />,
    },
  ];

  const activeTabMeta = tabs.find((t) => t.id === tab) ?? tabs[0];

  const themeToggle = (
    <div
      role="group"
      aria-label="Color theme"
      className="flex shrink-0 items-center gap-0.5 rounded-lg border border-line bg-surface p-0.5"
    >
      <button
        type="button"
        aria-label="Light mode"
        aria-pressed={theme === "light"}
        onClick={() => setTheme("light")}
        className={`focus-ring flex h-9 w-9 cursor-pointer touch-manipulation items-center justify-center rounded-md transition-colors duration-150 sm:h-7 sm:w-7 ${
          theme === "light" ? "bg-card text-amberx shadow-sm ring-1 ring-line" : "text-muted hover:text-amberx"
        }`}
      >
        <Sun size={14} />
      </button>
      <button
        type="button"
        aria-label="Dark mode"
        aria-pressed={theme === "dark"}
        onClick={() => setTheme("dark")}
        className={`focus-ring flex h-9 w-9 cursor-pointer touch-manipulation items-center justify-center rounded-md transition-colors duration-150 sm:h-7 sm:w-7 ${
          theme === "dark" ? "bg-card text-sky shadow-sm ring-1 ring-line" : "text-muted hover:text-ink"
        }`}
      >
        <Moon size={13} />
      </button>
    </div>
  );

  const statusBadge = compileError
    ? { dot: "bg-danger", text: "text-danger", pill: "border-danger/40 bg-danger/10", label: "COMPILE HALTED" }
    : isDirty
      ? { dot: "bg-amberx animate-pulse", text: "text-amberx", pill: "border-amberx/40 bg-amberx/10", label: "STAGED · UNCOMPILED" }
      : { dot: "bg-emerald", text: "text-emerald", pill: "border-emerald/40 bg-emerald/10", label: "SYNCED · READY" };

  return (
    <div className="relative flex min-h-dvh flex-col overflow-x-hidden text-ink xl:h-full xl:flex-row xl:overflow-hidden">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>
      <span className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {liveStatus}
      </span>

      {/* Left Navigation Sidebar */}
      <aside className="relative z-10 flex shrink-0 flex-col justify-between border-b border-line bg-card/95 px-3.5 py-3 xl:w-[208px] xl:border-b-0 xl:border-r xl:px-3.5 xl:py-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between xl:flex-col xl:items-stretch xl:gap-6">
          {/* Brand Identity (+ mobile theme toggle) */}
          <div className="flex items-center justify-between gap-3 xl:border-b xl:border-line/80 xl:pb-4">
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-cobalt/35 bg-cobalt/15 text-cobalt dark:border-sky/35 dark:bg-sky/10 dark:text-sky">
                <ShieldLock size={20} />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-base font-bold tracking-tight text-ink">AutoNet</span>
                  <span className="rounded-md border border-line bg-surface px-1.5 py-0.5 font-mono text-[10px] font-semibold text-muted">
                    v2.1
                  </span>
                </div>
                <p className="truncate text-[11px] text-muted">NetDevOps Compiler</p>
              </div>
            </div>
            <div className="sm:hidden">{themeToggle}</div>
          </div>

          {/* Primary Workspace Nav */}
          <nav className="grid grid-cols-3 gap-1.5 sm:flex sm:flex-wrap xl:flex-col xl:gap-1.5" aria-label="Primary workspace navigation">
            {tabs.map((t) => {
              const active = tab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  aria-current={active ? "page" : undefined}
                  onClick={() => setTab(t.id)}
                  className={`focus-ring flex min-h-[44px] cursor-pointer touch-manipulation items-center justify-center gap-2 rounded-lg px-2.5 py-2 text-center text-xs font-medium transition-colors duration-150 sm:min-h-[38px] sm:px-3 sm:text-left xl:justify-start ${
                    active
                      ? "bg-cobalt font-semibold text-white shadow-sm"
                      : "border border-line/70 bg-surface/60 text-muted hover:border-line hover:bg-surface hover:text-ink xl:border-transparent xl:bg-transparent"
                  }`}
                >
                  <span className={active ? "text-white" : "text-cobalt dark:text-sky"}>{t.icon}</span>
                  <span className="leading-tight sm:hidden">{t.shortLabel}</span>
                  <span className="hidden leading-tight sm:inline">{t.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        {/* Bottom Environment Footer (desktop) */}
        <div className="mt-6 hidden rounded-lg border border-line/80 bg-surface/60 p-3 xl:block">
          <div className="text-[11px] font-semibold text-ink">Zero-Touch Target</div>
          <p className="mt-0.5 text-[11px] leading-relaxed text-muted">Cisco 2911 / 2960 IOS · VLSM + FLSM</p>
          <div className="mt-2 flex items-center justify-between border-t border-line/70 pt-2 font-mono text-[10px] text-muted">
            <span>Compile</span>
            <kbd className="rounded border border-line bg-card px-1.5 py-0.5 text-[10px] font-semibold text-ink">Ctrl+Enter</kbd>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="relative z-10 flex min-h-0 min-w-0 flex-1 flex-col">
        {/* Top Action Bar */}
        <header className="flex flex-col gap-2.5 border-b border-line/80 bg-card/60 px-3.5 py-2.5 sm:px-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="hidden min-w-0 lg:block">
            <h1 className="truncate text-sm font-semibold tracking-tight text-ink">{activeTabMeta.label}</h1>
            <p className="truncate text-xs text-muted">{activeTabMeta.subtitle}</p>
          </div>

          <div className="flex w-full flex-wrap items-center gap-2 lg:w-auto lg:justify-end">
            {/* Preset Selector */}
            <label
              htmlFor="preset-select"
              className="flex min-h-[44px] basis-full cursor-pointer items-center gap-2 rounded-lg border border-line bg-card px-3 py-1.5 focus-within:border-cobalt focus-within:ring-2 focus-within:ring-cobalt/30 sm:min-h-[36px] sm:basis-auto"
            >
              <Building2 size={14} className="shrink-0 text-cobalt dark:text-sky" />
              <span className="sr-only">Network preset</span>
              <select
                id="preset-select"
                name="preset"
                aria-label="Network preset"
                className="w-full cursor-pointer bg-transparent text-base font-medium text-ink outline-none sm:text-xs"
                value={preset}
                onChange={(e) => loadPreset(e.target.value)}
              >
                {Object.entries(PRESETS).map(([k, p]) => (
                  <option key={k} value={k} className="bg-card text-ink">
                    {p.label}
                  </option>
                ))}
              </select>
            </label>

            {isDirty && (
              <span className="inline-flex items-center rounded-md border border-amberx/45 bg-amberx/10 px-2.5 py-1 font-mono text-[11px] font-semibold text-amberx">
                Unsaved draft
              </span>
            )}

            <button
              type="button"
              title="Compile network intent (Ctrl+Enter)"
              className={`btn btn-primary min-w-[108px] flex-1 !px-4 font-semibold sm:flex-initial ${
                flash ? "ring-2 ring-emerald" : isDirty ? "ring-2 ring-amberx/75" : ""
              }`}
              onClick={doCompile}
            >
              <Play size={13} /> Compile
            </button>

            <button
              type="button"
              className="btn"
              disabled={!shown?.plan}
              onClick={() =>
                shown.plan &&
                downloadText(`${shown.plan.intent.network_name.replace(/\W+/g, "_")}_all_configs.txt`, bundleConfigs(shown.configs))
              }
            >
              <Download size={13} /> Export All (.txt)
            </button>

            <button
              type="button"
              className="btn"
              disabled={!shown?.plan}
              onClick={() => shown?.plan && downloadCsv("ipam_matrix.csv", ipamCsv(shown.plan))}
            >
              <FileSpreadsheet size={13} /> IPAM (.csv)
            </button>

            <div className="hidden sm:block">{themeToggle}</div>
          </div>
        </header>

        {/* NOC Telemetry Status Strip */}
        {shown.plan && (
          <div className="mx-3.5 mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-xl border border-line bg-card px-3.5 py-2 font-mono text-[11px] tabular-nums text-muted shadow-sm sm:mx-4">
            <span className={`inline-flex items-center gap-2 rounded-md border px-2 py-0.5 font-semibold ${statusBadge.pill} ${statusBadge.text}`}>
              <span className={`inline-block h-2 w-2 rounded-full ${statusBadge.dot}`} aria-hidden="true" />
              {statusBadge.label}
            </span>
            <strong className="max-w-full break-words font-sans text-xs font-semibold text-ink">{shown.plan.intent.network_name}</strong>
            <span className="hidden text-line sm:inline" aria-hidden="true">
              /
            </span>
            <span className="max-w-full break-all sm:break-normal">
              DOMAIN <strong className="text-sky">{shown.plan.intent.domain_name}</strong>
            </span>
            <span className="hidden text-line md:inline" aria-hidden="true">
              /
            </span>
            <span>
              IGP{" "}
              <strong className="text-ink">
                {shown.plan.intent.routing_protocol}
                {shown.plan.intent.routing_protocol === "OSPFv2" ? ` (Area ${shown.plan.intent.ospf_area})` : ""}
              </strong>
            </span>
            <span className="hidden text-line md:inline" aria-hidden="true">
              /
            </span>
            <span>
              LAN <strong className="text-ink">{shown.plan.intent.lan_base_cidr}</strong>
            </span>
            <span className="hidden text-line md:inline" aria-hidden="true">
              /
            </span>
            <span>
              WAN <strong className="text-wan">{shown.plan.intent.wan_base_cidr}</strong>
            </span>
            <span className="ml-auto hidden text-muted xl:inline">
              {shown.plan.hqVlans.length} VLANs · {shown.plan.branches.length} Branches · {shown.configs.length} Configs
            </span>
          </div>
        )}

        {compileError && (
          <div
            role="alert"
            className="mx-3.5 mt-2.5 rounded-xl border border-danger/45 bg-danger/10 px-3.5 py-2.5 font-mono text-xs text-danger sm:mx-4"
          >
            Compilation halted: {compileError}
          </div>
        )}

        <main id="main-content" tabIndex={-1} className="min-h-0 flex-1 p-3.5 outline-none sm:p-4">
          {tab === "compiler" && (
            <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 xl:h-full xl:grid-cols-[minmax(285px,0.95fr)_minmax(0,1.85fr)_minmax(300px,1.1fr)]">
              <div className="min-w-0 md:order-1 md:col-span-1 xl:order-1 xl:h-full xl:min-h-0">
                <IntentEditor
                  intent={intent}
                  jsonText={jsonText}
                  jsonError={jsonError}
                  sourceName={sourceName}
                  onJson={onJson}
                  onIntent={onIntent}
                  onImportJson={onImportJson}
                  onFormat={() => {
                    try {
                      setJsonText(fmt(JSON.parse(jsonText)));
                    } catch {
                      /* keep text */
                    }
                  }}
                />
              </div>
              <div className="min-w-0 md:order-3 md:col-span-2 xl:order-2 xl:col-span-1 xl:h-full xl:min-h-0">
                {shown?.plan ? (
                  <IpamDashboard
                    plan={shown.plan}
                    stale={isDirty || !!compileError}
                    staleMessage={compileError ? "showing last valid plan" : "pending changes — click Compile"}
                  />
                ) : (
                  <Empty />
                )}
              </div>
              <div className="min-w-0 md:order-2 md:col-span-1 xl:order-3 xl:h-full xl:min-h-0">
                <CliViewer configs={shown?.configs ?? []} />
              </div>
            </div>
          )}
          {tab === "topology" && (
            <div className="xl:h-full xl:overflow-auto">{shown?.plan ? <TopologySim plan={shown.plan} /> : <Empty />}</div>
          )}
          {tab === "wireshark" && (
            <div className="xl:h-full xl:overflow-auto">{shown?.plan ? <WiresharkGuide plan={shown.plan} /> : <Empty />}</div>
          )}
        </main>
      </div>
    </div>
  );
}

function Empty() {
  return <div className="panel flex items-center justify-center p-8 text-sm text-muted">Fix the intent and click Compile to see output.</div>;
}
