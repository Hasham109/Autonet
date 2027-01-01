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

  const tabs: { id: Tab; label: string; shortLabel: string; icon: React.ReactNode }[] = [
    { id: "compiler", label: "Compiler Workspace", shortLabel: "Compiler", icon: <Code2 size={15} /> },
    { id: "topology", label: "Topology & Failover", shortLabel: "Topology", icon: <Workflow size={15} /> },
    { id: "wireshark", label: "Wireshark SOC Guide", shortLabel: "SOC Guide", icon: <Shield size={15} /> },
  ];

  const themeToggle = (
    <div
      role="group"
      aria-label="Color theme"
      className="flex shrink-0 items-center gap-0.5 rounded-full border border-line bg-card/90 p-0.5 shadow-sm"
    >
      <button
        type="button"
        aria-label="Light mode"
        aria-pressed={theme === "light"}
        onClick={() => setTheme("light")}
        className={`focus-ring flex h-9 w-9 cursor-pointer touch-manipulation items-center justify-center rounded-full transition-colors duration-150 sm:h-8 sm:w-8 ${
          theme === "light" ? "bg-amberx/20 text-amberx ring-1 ring-amberx/40" : "text-muted hover:text-amberx"
        }`}
      >
        <Sun size={14} />
      </button>
      <button
        type="button"
        aria-label="Dark mode"
        aria-pressed={theme === "dark"}
        onClick={() => setTheme("dark")}
        className={`focus-ring flex h-9 w-9 cursor-pointer touch-manipulation items-center justify-center rounded-full transition-colors duration-150 sm:h-8 sm:w-8 ${
          theme === "dark" ? "bg-surface text-sky ring-1 ring-sky/40" : "text-muted hover:text-ink"
        }`}
      >
        <Moon size={13} />
      </button>
    </div>
  );

  const statusBadge = compileError
    ? { dot: "bg-red-500", text: "text-red-600 dark:text-red-400", label: "COMPILE HALTED" }
    : isDirty
      ? { dot: "bg-amberx animate-pulse", text: "text-amberx", label: "STAGED · UNCOMPILED" }
      : { dot: "bg-emerald", text: "text-emerald", label: "SYNCED · READY" };

  return (
    <div className="relative flex min-h-dvh flex-col overflow-x-hidden text-ink xl:h-full xl:flex-row xl:overflow-hidden">
      {/* Subtle sweeping aurora wave lines matching reference aesthetic */}
      <svg
        aria-hidden="true"
        viewBox="0 0 1600 900"
        preserveAspectRatio="none"
        className="pointer-events-none fixed inset-0 z-0 hidden h-full w-full opacity-35 dark:block"
      >
        <defs>
          <linearGradient id="waveTop" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.45" />
            <stop offset="50%" stopColor="#2563eb" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#0ea5e9" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="waveBot" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#0ea5e9" stopOpacity="0.15" />
            <stop offset="55%" stopColor="#38bdf8" stopOpacity="0.38" />
            <stop offset="100%" stopColor="#2563eb" stopOpacity="0.1" />
          </linearGradient>
        </defs>
        <path d="M-40,180 C260,70 520,250 860,110 C1180,-20 1380,95 1640,30" fill="none" stroke="url(#waveTop)" strokeWidth="1.5" />
        <path d="M-40,860 C340,790 660,910 1060,820 C1300,765 1480,825 1640,780" fill="none" stroke="url(#waveBot)" strokeWidth="1.8" />
        <path d="M-40,885 C390,820 740,920 1120,845 C1350,800 1500,855 1640,815" fill="none" stroke="url(#waveBot)" strokeWidth="1" opacity="0.6" />
      </svg>

      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>
      <span className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {liveStatus}
      </span>

      {/* Left Navigation Sidebar */}
      <aside className="relative z-10 flex shrink-0 flex-col justify-between overflow-hidden border-b border-line/70 bg-card/65 px-3 py-2.5 backdrop-blur-md xl:w-[180px] xl:border-b-0 xl:border-r-0 xl:bg-transparent xl:py-4 xl:backdrop-blur-none">
        <div className="relative z-10 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between xl:flex-col xl:items-stretch xl:gap-5">
          {/* Brand Logo (+ mobile theme toggle so dark/light stays top-right on phones) */}
          <div className="flex items-center justify-between gap-2.5 xl:flex-col xl:items-center xl:gap-1.5 xl:px-1 xl:pt-1 xl:text-center">
            <div className="flex items-center gap-2.5 xl:flex-col xl:items-center">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-sky/45 bg-gradient-to-br from-cobalt/35 to-sky/20 text-sky shadow-[0_0_26px_rgba(56,189,248,0.4)] xl:h-11 xl:w-11">
                <ShieldLock size={22} />
              </div>
              <div>
                <div className="flex items-center justify-start gap-2 xl:justify-center">
                  <span className="text-lg font-bold tracking-tight text-ink xl:text-xl">AutoNet</span>
                  <span className="rounded border border-sky/30 bg-sky/10 px-1.5 py-0.5 font-mono text-[9px] font-semibold text-sky xl:hidden">
                    v2.1
                  </span>
                </div>
                <p className="text-[11px] leading-snug text-muted">
                  Intent-Based <span className="hidden xl:inline"><br /></span>NetDevOps Compiler
                </p>
              </div>
            </div>
            <div className="sm:hidden">{themeToggle}</div>
          </div>

          {/* Nav Links: clean 3-tab strip on phones, full labels on tablet/desktop */}
          <nav className="grid grid-cols-3 gap-1.5 sm:flex sm:flex-wrap xl:flex-col xl:gap-2" aria-label="Primary workspace navigation">
            {tabs.map((t) => {
              const active = tab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  aria-current={active ? "page" : undefined}
                  onClick={() => setTab(t.id)}
                  className={`focus-ring flex min-h-[42px] cursor-pointer touch-manipulation items-center justify-center gap-1.5 rounded-xl px-2 py-2 text-center text-xs font-medium transition-colors duration-150 sm:min-h-[40px] sm:gap-2.5 sm:px-3 sm:text-left xl:justify-start ${
                    active
                      ? "btn-blue font-semibold"
                      : "border border-line/60 bg-surface/35 text-muted hover:border-line hover:bg-surface/75 hover:text-ink xl:border-transparent xl:bg-transparent"
                  }`}
                >
                  <span className={active ? "text-white" : "text-sky"}>{t.icon}</span>
                  <span className="sm:hidden leading-tight">{t.shortLabel}</span>
                  <span className="hidden leading-tight sm:inline">{t.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        {/* Bottom Wireframe Globe Graphic + Tagline (desktop) */}
        <div className="relative z-10 mt-6 hidden xl:block">
          <svg
            viewBox="0 0 180 130"
            className="pointer-events-none -mx-3 mb-2 w-[195px] text-sky opacity-55"
            aria-hidden="true"
          >
            <circle cx="48" cy="94" r="62" fill="none" stroke="currentColor" strokeWidth="0.9" />
            <ellipse cx="48" cy="94" rx="62" ry="24" fill="none" stroke="currentColor" strokeWidth="0.7" />
            <ellipse cx="48" cy="94" rx="28" ry="62" fill="none" stroke="currentColor" strokeWidth="0.7" />
            <path d="M8 58 L48 34 L98 48 L138 78 L96 112 L34 118 Z" fill="none" stroke="currentColor" strokeWidth="0.8" />
            <path d="M48 34 L54 90 L98 48 M54 90 L96 112 M8 58 L54 90" fill="none" stroke="currentColor" strokeWidth="0.65" />
            {[
              [8, 58],
              [48, 34],
              [98, 48],
              [138, 78],
              [54, 90],
              [96, 112],
            ].map(([cx, cy], idx) => (
              <circle key={idx} cx={cx} cy={cy} r="2.3" fill="currentColor" />
            ))}
          </svg>
          <div className="px-1 text-[10.5px] font-medium tracking-wide text-muted">Secure. Automate. Scale.</div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="relative z-10 flex min-h-0 min-w-0 flex-1 flex-col">
        {/* Top Action Bar */}
        <header className="flex flex-wrap items-center gap-2 px-3 pb-2 pt-2.5 sm:gap-2.5 sm:px-4 sm:pb-2.5 sm:pt-3.5">
          <div className="flex w-full flex-wrap items-center justify-end gap-2 sm:gap-2.5">
            {/* Preset Selector Pill */}
            <label htmlFor="preset-select" className="flex min-h-[42px] basis-full cursor-pointer items-center gap-2 rounded-xl border border-line bg-card/90 px-3 py-1.5 shadow-sm backdrop-blur-md focus-within:ring-2 focus-within:ring-sky sm:min-h-[36px] sm:basis-auto">
              <Building2 size={14} className="shrink-0 text-sky" />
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
              <span className="rounded-xl border border-amberx/45 bg-amberx/15 px-2.5 py-1.5 font-mono text-[10.5px] font-semibold text-amberx">
                Pending changes
              </span>
            )}

            <button
              type="button"
              title="Compile network intent (Ctrl+Enter)"
              className={`btn btn-primary min-w-[100px] flex-1 !rounded-xl !px-4 font-semibold sm:flex-initial ${
                flash ? "ring-2 ring-emerald" : isDirty ? "ring-2 ring-amberx/80" : ""
              }`}
              onClick={doCompile}
            >
              <Play size={12} /> Compile
            </button>

            <button
              type="button"
              className="btn !rounded-xl !px-3"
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
              className="btn !rounded-xl !px-3"
              disabled={!shown?.plan}
              onClick={() => shown?.plan && downloadCsv("ipam_matrix.csv", ipamCsv(shown.plan))}
            >
              <FileSpreadsheet size={13} /> IPAM (.csv)
            </button>

            <div className="hidden sm:block">{themeToggle}</div>
          </div>
        </header>

        {/* NOC Telemetry Status Pill */}
        {shown.plan && (
          <div className="mx-3 mb-3 flex flex-wrap items-center gap-x-3.5 gap-y-1 rounded-2xl border border-line/85 bg-card/85 px-4 py-2 font-mono text-[11px] tabular-nums text-muted shadow-sm backdrop-blur-md sm:mx-4">
            <span className={`flex items-center gap-2 font-semibold ${statusBadge.text}`}>
              <span className={`inline-block h-2.5 w-2.5 rounded-full ${statusBadge.dot}`} aria-hidden="true" />
              {statusBadge.label}
            </span>
            <span className="hidden text-line sm:inline" aria-hidden="true">|</span>
            <strong className="font-sans text-xs font-semibold text-ink">{shown.plan.intent.network_name}</strong>
            <span className="hidden text-line sm:inline" aria-hidden="true">|</span>
            <span>
              DOMAIN <strong className="text-sky">{shown.plan.intent.domain_name}</strong>
            </span>
            <span className="hidden text-line md:inline" aria-hidden="true">|</span>
            <span>
              IGP{" "}
              <strong className="text-ink">
                {shown.plan.intent.routing_protocol}
                {shown.plan.intent.routing_protocol === "OSPFv2" ? ` (Area ${shown.plan.intent.ospf_area})` : ""}
              </strong>
            </span>
            <span className="hidden text-line md:inline" aria-hidden="true">|</span>
            <span>
              LAN <strong className="text-ink">{shown.plan.intent.lan_base_cidr}</strong>
            </span>
            <span className="hidden text-line md:inline" aria-hidden="true">|</span>
            <span>
              WAN <strong className="text-wan">{shown.plan.intent.wan_base_cidr}</strong>
            </span>
            <span className="ml-auto hidden xl:inline">
              {shown.plan.hqVlans.length} VLANs · {shown.plan.branches.length} Branches · {shown.configs.length} Configs
            </span>
          </div>
        )}

        {compileError && (
          <div
            role="alert"
            className="mx-3 mb-2.5 rounded-xl border border-red-500/45 bg-red-500/10 px-4 py-2 font-mono text-xs text-red-700 dark:text-red-300 sm:mx-4"
          >
            Compilation halted: {compileError}
          </div>
        )}

        <main id="main-content" tabIndex={-1} className="min-h-0 flex-1 px-3 pb-3 outline-none sm:px-4">
          {tab === "compiler" && (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:h-full xl:grid-cols-[minmax(285px,1fr)_minmax(0,1.72fr)_minmax(300px,1.15fr)]">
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
