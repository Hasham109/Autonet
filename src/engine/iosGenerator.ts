import type { CompiledPlan, DeviceConfig, Subnet, WanLink } from "../types/network";
import { branchRouterName, serverIp } from "./compiler";
import { intToIp } from "./ipv4Math";
import { shortestPath } from "./pathfinder";

interface Iface {
  name: string;
  ip: string;
  mask: string;
  desc: string;
  linkId: string;
}

/** Interfaces (WAN) for a device, in link order. */
export function wanInterfaces(plan: CompiledPlan, device: string): Iface[] {
  const isIsp = device.startsWith("ISP-Core");
  let idx = isIsp ? 0 : 1;
  const out: Iface[] = [];
  for (const l of plan.wan) {
    if (l.a !== device && l.b !== device) continue;
    const mine = l.a === device;
    const peer = mine ? l.b : l.a;
    out.push({
      name: `GigabitEthernet0/${idx++}`,
      ip: mine ? l.ipA : l.ipB,
      mask: l.subnet.mask,
      desc: `WAN link ${l.id} to ${peer} (${l.subnet.network}/${l.subnet.prefix})`,
      linkId: l.id,
    });
  }
  return out;
}

function classfulNet(ip: string): string {
  const o = ip.split(".").map(Number);
  if (o[0] < 128) return `${o[0]}.0.0.0`;
  if (o[0] < 192) return `${o[0]}.${o[1]}.0.0`;
  return `${o[0]}.${o[1]}.${o[2]}.0`;
}

const ROUTER_ORDER = (plan: CompiledPlan) => [
  "HQ-Router",
  "ISP-Core-A",
  "ISP-Core-B",
  "ISP-Core-C",
  "Server-Router",
  ...plan.intent.branches.map((b) => branchRouterName(b.name)),
];

function header(plan: CompiledPlan, host: string, domainSsh: boolean): string[] {
  const s = plan.intent.security;
  const l = ["enable", "configure terminal", `hostname ${host}`, "no ip domain-lookup", "service password-encryption", `enable secret ${s.enable_secret}`];
  if (domainSsh && s.ssh_hardening) {
    l.push(
      `ip domain-name ${plan.intent.domain_name}`,
      `username admin secret ${s.enable_secret}`,
      "crypto key generate rsa modulus 2048",
      "ip ssh version 2",
      "line vty 0 4",
      " login local",
      " transport input ssh",
      " exit",
    );
  }
  l.push("line console 0", " logging synchronous", " exit", "!");
  return l;
}

function footer(): string[] {
  return ["end", "write memory"];
}

function ifaceBlock(i: Iface, ospfKey: string | null, extra: string[] = []): string[] {
  const l = ["interface " + i.name, ` description ${i.desc}`, ` ip address ${i.ip} ${i.mask}`];
  if (ospfKey) l.push(` ip ospf message-digest-key 1 md5 ${ospfKey}`);
  l.push(...extra, " no shutdown", " exit", "!");
  return l;
}

/** Connected networks a router advertises: [network, wildcard, mask, prefix] */
function connected(plan: CompiledPlan, device: string): Subnet[] {
  const lanOwned: Subnet[] =
    device === "HQ-Router" ? plan.hqVlans : device === "Server-Router" ? [plan.server] : plan.intent.branches.some((b) => branchRouterName(b.name) === device) ? [plan.branches.find((s) => branchRouterName(s.name) === device)!] : [];
  const wan = plan.wan.filter((l) => l.a === device || l.b === device).map((l) => l.subnet);
  return [...lanOwned, ...wan];
}

function routingBlock(plan: CompiledPlan, device: string, routerIdx: number): string[] {
  const it = plan.intent;
  const nets = connected(plan, device);
  const wans = wanInterfaces(plan, device);
  const passive = it.security.passive_interface_default;
  const l: string[] = [];
  if (it.routing_protocol === "OSPFv2") {
    l.push(`router ospf ${it.ospf_process_id}`, ` router-id ${routerIdx}.${routerIdx}.${routerIdx}.${routerIdx}`, ` area ${it.ospf_area} authentication message-digest`);
    if (passive) {
      l.push(" passive-interface default");
      for (const w of wans) l.push(` no passive-interface ${w.name}`);
    }
    for (const n of nets) l.push(` network ${n.network} ${n.wildcard} area ${it.ospf_area}`);
    l.push(" exit", "!");
  } else if (it.routing_protocol === "RIPv2") {
    l.push("router rip", " version 2", " no auto-summary");
    if (passive) {
      l.push(" passive-interface default");
      for (const w of wans) l.push(` no passive-interface ${w.name}`);
    }
    for (const n of Array.from(new Set(nets.map((s) => classfulNet(s.network))))) l.push(` network ${n}`);
    l.push(" exit", "!");
  } else {
    l.push("! STATIC routing (no dynamic failover; routes follow the primary shortest path)");
    const edges = plan.wan.map((w) => ({ id: w.id, a: w.a, b: w.b, up: true }));
    const owners: [string, Subnet][] = [
      ...plan.hqVlans.map((s): [string, Subnet] => ["HQ-Router", s]),
      ["Server-Router", plan.server],
      ...plan.branches.map((s): [string, Subnet] => [branchRouterName(s.name), s]),
    ];
    for (const [owner, s] of owners) {
      if (owner === device) continue;
      const p = shortestPath(edges, device, owner);
      if (!p.reachable) continue;
      const link = plan.wan.find((w) => w.id === p.edges[0])!;
      const nh = link.a === device ? link.ipB : link.ipA;
      l.push(`ip route ${s.network} ${s.mask} ${nh}`);
    }
    l.push("!");
  }
  return l;
}

function hqRouter(plan: CompiledPlan, idx: number): string[] {
  const os = plan.intent.routing_protocol === "OSPFv2" ? plan.intent.security.ospf_auth_key : null;
  const helper = serverIp(plan, plan.intent.server_zone.dhcp_offset);
  const l = header(plan, "HQ-Router", true);
  l.push("! Router-on-a-Stick: LAN trunk to HQ-Core-SW", "interface GigabitEthernet0/0", " description Trunk to HQ-Core-SW (802.1Q)", " no ip address", " no shutdown", " exit", "!");
  for (const v of plan.hqVlans) {
    l.push(
      `interface GigabitEthernet0/0.${v.vlan}`,
      ` description VLAN ${v.vlan} ${v.name} (${v.type} ${v.network}/${v.prefix})`,
      ` encapsulation dot1Q ${v.vlan}`,
      ` ip address ${v.gateway} ${v.mask}`,
      ` ip helper-address ${helper}`,
      " exit",
      "!",
    );
  }
  for (const w of wanInterfaces(plan, "HQ-Router")) l.push(...ifaceBlock(w, os));
  l.push(...routingBlock(plan, "HQ-Router", idx), ...footer());
  return l;
}

function isp(plan: CompiledPlan, name: string, idx: number): string[] {
  const os = plan.intent.routing_protocol === "OSPFv2" ? plan.intent.security.ospf_auth_key : null;
  const l = header(plan, name, true);
  const w = wanInterfaces(plan, name);
  if (w.length > 3) l.push(`! NOTE: ${name} needs ${w.length} Gigabit ports - add an HWIC-4ESW/extra module in Packet Tracer`, "!");
  for (const i of w) l.push(...ifaceBlock(i, os));
  l.push(...routingBlock(plan, name, idx), ...footer());
  return l;
}

function serverRouter(plan: CompiledPlan, idx: number): string[] {
  const os = plan.intent.routing_protocol === "OSPFv2" ? plan.intent.security.ospf_auth_key : null;
  const s = plan.server;
  const l = header(plan, "Server-Router", true);
  l.push("interface GigabitEthernet0/0", ` description Server DMZ gateway (${s.network}/${s.prefix})`, ` ip address ${s.gateway} ${s.mask}`, " no shutdown", " exit", "!");
  for (const w of wanInterfaces(plan, "Server-Router")) l.push(...ifaceBlock(w, os));
  l.push(...routingBlock(plan, "Server-Router", idx), ...footer());
  return l;
}

function branchRouter(plan: CompiledPlan, name: string, subnet: Subnet, idx: number): string[] {
  const os = plan.intent.routing_protocol === "OSPFv2" ? plan.intent.security.ospf_auth_key : null;
  const helper = serverIp(plan, plan.intent.server_zone.dhcp_offset);
  const l = header(plan, name, true);
  l.push(
    "interface GigabitEthernet0/0",
    ` description Branch LAN ${subnet.name} (FLSM ${subnet.network}/${subnet.prefix})`,
    ` ip address ${subnet.gateway} ${subnet.mask}`,
    ` ip helper-address ${helper}`,
    " no shutdown",
    " exit",
    "!",
  );
  for (const w of wanInterfaces(plan, name)) l.push(...ifaceBlock(w, os));
  l.push(...routingBlock(plan, name, idx), ...footer());
  return l;
}

export function hqSwitch(plan: CompiledPlan): string[] {
  const l = header(plan, "HQ-Core-SW", true);
  const vlans = [...plan.hqVlans];
  for (const v of vlans) l.push(`vlan ${v.vlan}`, ` name ${v.name}`, " exit");
  l.push("!");
  const usable = 24;
  const per = Math.max(1, Math.floor(usable / vlans.length));
  let port = 1;
  for (const v of vlans) {
    if (port > usable) break;
    const end = Math.min(usable, port + per - 1);
    l.push(
      port === end ? `interface FastEthernet0/${port}` : `interface range FastEthernet0/${port} - ${end}`,
      ` description Access VLAN ${v.vlan} ${v.name}`,
      " switchport mode access",
      ` switchport access vlan ${v.vlan}`,
      " switchport port-security",
      " switchport port-security maximum 2",
      " switchport port-security violation restrict",
      " switchport port-security mac-address sticky",
      " exit",
      "!",
    );
    port = end + 1;
  }
  if (port <= usable) {
    l.push(`interface range FastEthernet0/${port} - ${usable}`, " description UNUSED - administratively disabled", " shutdown", " exit", "!");
  }
  l.push(
    "interface GigabitEthernet0/1",
    " description 802.1Q trunk to HQ-Router",
    " switchport mode trunk",
    ` switchport trunk allowed vlan ${vlans.map((v) => v.vlan).join(",")}`,
    " no shutdown",
    " exit",
    "!",
    ...footer(),
  );
  return l;
}

export function serverGuiSpecs(plan: CompiledPlan): string[] {
  const it = plan.intent;
  const dhcp = serverIp(plan, it.server_zone.dhcp_offset);
  const dns = serverIp(plan, it.server_zone.dns_offset);
  const https = serverIp(plan, it.server_zone.https_offset);
  const s = plan.server;
  const l: string[] = [
    `# Packet Tracer Server-PT GUI Settings — ${it.network_name}`,
    "# Configure each Server-PT in the DMZ via Desktop / Config / Services tabs.",
    "",
    `== DHCP Server (Server-PT, static IP ${dhcp}) ==`,
    `FastEthernet0 : IP ${dhcp}  Mask ${s.mask}  Gateway ${s.gateway}  DNS ${dns}`,
    "Services > DHCP > Service ON. Create one pool per subnet:",
    "",
    "Pool Name          Default Gateway   DNS Server   Start IP           Subnet Mask        Max Users",
  ];
  const pools: { name: string; s: Subnet }[] = [
    ...plan.hqVlans.map((v) => ({ name: `VLAN${v.vlan}-${v.name}`, s: v })),
    ...plan.branches.map((b) => ({ name: `BR-${b.name}`, s: b })),
  ];
  for (const p of pools) {
    const start = intToIp(p.s.networkInt + 2);
    const max = p.s.blockSize - 3;
    l.push(`${p.name.padEnd(18)} ${p.s.gateway.padEnd(17)} ${dns.padEnd(12)} ${start.padEnd(18)} ${p.s.mask.padEnd(18)} ${max}`);
  }
  l.push(
    "(Start IP skips the router gateway .1; Max Users = usable hosts - 1.)",
    "",
    `== DNS Server (Server-PT, static IP ${dns}) ==`,
    `FastEthernet0 : IP ${dns}  Mask ${s.mask}  Gateway ${s.gateway}`,
    "Services > DNS > Service ON. Add A records:",
    `  Name: ${it.domain_name}        Type: A   Address: ${https}`,
    `  Name: www.${it.domain_name}    Type: A   Address: ${https}`,
    "",
    `== HTTPS Web Server (Server-PT, static IP ${https}) ==`,
    `FastEthernet0 : IP ${https}  Mask ${s.mask}  Gateway ${s.gateway}  DNS ${dns}`,
    "Services > HTTP > HTTP: OFF, HTTPS: ON (HTTPS-only).",
    `Edit index.html to brand the page for ${it.network_name}.`,
    "",
    "== Verification from a PC ==",
    "  ipconfig /renew",
    `  ping ${it.domain_name}`,
    `  tracert ${it.domain_name}`,
    `  Browser: https://${it.domain_name}`,
  );
  return l;
}

export function generateConfigs(plan: CompiledPlan): DeviceConfig[] {
  const order = ROUTER_ORDER(plan);
  const rid = (n: string) => order.indexOf(n) + 1;
  const out: DeviceConfig[] = [];
  const add = (name: string, kind: DeviceConfig["kind"], lines: string[], ext = "txt") =>
    out.push({ name, kind, filename: `${name}.${ext}`, content: lines.join("\n") + "\n" });

  add("HQ-Router", "router", hqRouter(plan, rid("HQ-Router")));
  add("HQ-Core-SW", "switch", hqSwitch(plan));
  for (const n of ["ISP-Core-A", "ISP-Core-B", "ISP-Core-C"]) add(n, "router", isp(plan, n, rid(n)));
  add("Server-Router", "router", serverRouter(plan, rid("Server-Router")));
  plan.intent.branches.forEach((b, i) => {
    const n = branchRouterName(b.name);
    add(n, "router", branchRouter(plan, n, plan.branches[i], rid(n)));
  });
  add("Server-GUI-Specs", "server", serverGuiSpecs(plan));
  return out;
}

export type { WanLink };
