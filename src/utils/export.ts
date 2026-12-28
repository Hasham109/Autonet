function download(filename: string, text: string, mime = "text/plain") {
  const blob = new Blob([text], { type: mime + ";charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadText(filename: string, text: string) {
  download(filename, text);
}

export function downloadCsv(filename: string, text: string) {
  download(filename, text, "text/csv");
}

export function downloadJson(filename: string, data: unknown) {
  download(filename, JSON.stringify(data, null, 2) + "\n", "application/json");
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement("textarea");
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    ta.remove();
    return ok;
  }
}

import type { CompiledPlan, DeviceConfig } from "../types/network";

export function bundleConfigs(configs: DeviceConfig[]): string {
  return configs
    .map((c) => `${"=".repeat(70)}\n! DEVICE: ${c.name}\n${"=".repeat(70)}\n${c.content}`)
    .join("\n");
}

export function ipamCsv(plan: CompiledPlan): string {
  const head = ["Zone", "VLAN", "Name", "Req Hosts", "Network/CIDR", "Subnet Mask", "Wildcard Mask", "Gateway", "Usable Range", "Broadcast", "Type"];
  const rows = [...plan.lan, ...plan.wan.map((w) => w.subnet)].map((s) => [
    s.zone,
    s.vlan ?? "",
    s.name,
    s.reqHosts,
    `${s.network}/${s.prefix}`,
    s.mask,
    s.wildcard,
    s.type === "WAN" ? "" : s.gateway,
    `${s.firstUsable} - ${s.lastUsable}`,
    s.broadcast,
    s.type,
  ]);
  const esc = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
  return [head, ...rows].map((r) => r.map(esc).join(",")).join("\n") + "\n";
}
