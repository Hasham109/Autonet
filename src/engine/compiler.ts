import type {
  CompiledPlan,
  NetworkIntent,
  Subnet,
  SubnetType,
  WanLink,
} from "../types/network";
import {
  blockToPrefix,
  intToIp,
  nextPowerOfTwo,
  parseCidr,
  prefixToMask,
  prefixToWildcard,
} from "./ipv4Math";

export class CompileError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CompileError";
  }
}

/** Structural validation of an (untrusted) intent object. Returns human-readable errors. */
export function validateIntent(x: unknown): string[] {
  const errs: string[] = [];
  if (!x || typeof x !== "object") return ["Intent must be a JSON object."];
  const i = x as Partial<NetworkIntent>;
  const str = (v: unknown, k: string) => {
    if (typeof v !== "string" || !v.trim()) errs.push(`"${k}" must be a non-empty string.`);
  };
  str(i.network_name, "network_name");
  str(i.domain_name, "domain_name");
  str(i.lan_base_cidr, "lan_base_cidr");
  str(i.wan_base_cidr, "wan_base_cidr");
  if (!["OSPFv2", "RIPv2", "STATIC"].includes(i.routing_protocol as string))
    errs.push(`"routing_protocol" must be OSPFv2, RIPv2 or STATIC.`);
  if (!Number.isInteger(i.ospf_process_id) || (i.ospf_process_id as number) < 1)
    errs.push(`"ospf_process_id" must be a positive integer.`);
  if (!Number.isInteger(i.ospf_area) || (i.ospf_area as number) < 0)
    errs.push(`"ospf_area" must be a non-negative integer.`);
  const s = i.security;
  if (!s || typeof s !== "object") errs.push(`"security" object is required.`);
  else {
    str(s.ospf_auth_key, "security.ospf_auth_key");
    str(s.enable_secret, "security.enable_secret");
    if (typeof s.passive_interface_default !== "boolean")
      errs.push(`"security.passive_interface_default" must be boolean.`);
    if (typeof s.ssh_hardening !== "boolean") errs.push(`"security.ssh_hardening" must be boolean.`);
  }
  if (!Array.isArray(i.hq_vlans) || i.hq_vlans.length === 0) errs.push(`"hq_vlans" must be a non-empty array.`);
  else {
    const seen = new Set<number>();
    i.hq_vlans.forEach((v, n) => {
      if (!v || typeof v.name !== "string" || !v.name.trim()) errs.push(`hq_vlans[${n}].name is required.`);
      if (!Number.isInteger(v?.id) || v.id < 2 || v.id > 4094) errs.push(`hq_vlans[${n}].id must be 2-4094.`);
      else if (seen.has(v.id)) errs.push(`hq_vlans[${n}].id ${v.id} is duplicated.`);
      else seen.add(v.id);
      if (!Number.isInteger(v?.hosts) || v.hosts < 1) errs.push(`hq_vlans[${n}].hosts must be an integer ≥ 1.`);
    });
  }
  if (!Array.isArray(i.branches)) errs.push(`"branches" must be an array.`);
  else
    i.branches.forEach((b, n) => {
      if (!b || typeof b.name !== "string" || !b.name.trim()) errs.push(`branches[${n}].name is required.`);
      if (!Number.isInteger(b?.hosts) || b.hosts < 1) errs.push(`branches[${n}].hosts must be an integer ≥ 1.`);
    });
  const z = i.server_zone;
  if (!z || typeof z !== "object") errs.push(`"server_zone" object is required.`);
  else {
    str(z.name, "server_zone.name");
    if (!Number.isInteger(z.hosts) || z.hosts < 1) errs.push(`server_zone.hosts must be an integer ≥ 1.`);
    for (const k of ["dhcp_offset", "dns_offset", "https_offset"] as const)
      if (!Number.isInteger(z[k]) || z[k] < 2) errs.push(`server_zone.${k} must be an integer ≥ 2.`);
  }
  return errs;
}

interface Request {
  zone: string;
  vlan: number | null;
  name: string;
  hosts: number;
  type: SubnetType;
  blockSize: number;
  order: number;
}

function buildSubnet(r: { zone: string; vlan: number | null; name: string; hosts: number; type: SubnetType }, networkInt: number, blockSize: number): Subnet {
  const prefix = blockToPrefix(blockSize);
  const broadcast = networkInt + blockSize - 1;
  return {
    zone: r.zone,
    vlan: r.vlan,
    name: r.name,
    reqHosts: r.hosts,
    type: r.type,
    blockSize,
    prefix,
    network: intToIp(networkInt),
    networkInt,
    mask: prefixToMask(prefix),
    wildcard: prefixToWildcard(prefix),
    gateway: intToIp(networkInt + 1),
    firstUsable: intToIp(networkInt + 1),
    lastUsable: intToIp(broadcast - 1),
    broadcast: intToIp(broadcast),
  };
}

export function compile(intent: NetworkIntent): CompiledPlan {
  const errs = validateIntent(intent);
  if (errs.length) throw new CompileError(errs.join(" "));

  let lanBase, wanBase;
  try {
    lanBase = parseCidr(intent.lan_base_cidr);
    wanBase = parseCidr(intent.wan_base_cidr);
  } catch (e) {
    throw new CompileError((e as Error).message);
  }

  const maxBranchHosts = intent.branches.length ? Math.max(...intent.branches.map((b) => b.hosts)) : 0;
  const flsmBlock = intent.branches.length ? nextPowerOfTwo(maxBranchHosts + 2) : 0;

  const reqs: Request[] = [];
  let order = 0;
  for (const v of intent.hq_vlans)
    reqs.push({ zone: "Zone 1: Corporate HQ", vlan: v.id, name: v.name, hosts: v.hosts, type: "VLSM", blockSize: Math.max(4, nextPowerOfTwo(v.hosts + 2)), order: order++ });
  const sz = intent.server_zone;
  const serverBlock = Math.max(4, nextPowerOfTwo(Math.max(4, sz.hosts) + 2));
  // make sure the fixed server offsets fit in the block
  const neededOffset = Math.max(sz.dhcp_offset, sz.dns_offset, sz.https_offset);
  if (neededOffset > serverBlock - 2)
    throw new CompileError(`Server zone block (${serverBlock} IPs) is too small for offset .${neededOffset}; increase server_zone.hosts.`);
  reqs.push({ zone: "Zone 3: Server DMZ", vlan: null, name: sz.name, hosts: sz.hosts, type: "VLSM", blockSize: serverBlock, order: order++ });
  for (const b of intent.branches)
    reqs.push({ zone: "Zone 2: Branches", vlan: null, name: b.name, hosts: b.hosts, type: "FLSM", blockSize: flsmBlock, order: order++ });

  const totalRequired = reqs.reduce((s, r) => s + r.blockSize, 0);
  if (totalRequired > lanBase.capacity)
    throw new CompileError(
      `LAN IP Overflow: ${totalRequired} IPs required (after power-of-two block sizing) but ${intent.lan_base_cidr} only provides ${lanBase.capacity}.`,
    );

  // Strict descending block size (stable by declaration order) => binary-aligned, zero overlap
  const sorted = [...reqs].sort((a, b) => b.blockSize - a.blockSize || a.order - b.order);
  let cursor = lanBase.network;
  const lan: Subnet[] = sorted.map((r) => {
    const s = buildSubnet(r, cursor, r.blockSize);
    cursor += r.blockSize;
    return s;
  });

  // ---- WAN /30 links ----
  const linkDefs: { id: string; a: string; b: string }[] = [
    { id: "HQ-ISPA", a: "HQ-Router", b: "ISP-Core-A" },
    { id: "ISPA-ISPB", a: "ISP-Core-A", b: "ISP-Core-B" },
    { id: "ISPA-ISPC", a: "ISP-Core-A", b: "ISP-Core-C" },
    { id: "ISPB-ISPC", a: "ISP-Core-B", b: "ISP-Core-C" },
    { id: "ISPC-SRV", a: "ISP-Core-C", b: "Server-Router" },
    ...intent.branches.map((b, n) => ({ id: `ISPB-BR${n + 1}`, a: "ISP-Core-B", b: branchRouterName(b.name) })),
  ];
  if (linkDefs.length * 4 > wanBase.capacity)
    throw new CompileError(
      `WAN IP Overflow: ${linkDefs.length} /30 links need ${linkDefs.length * 4} IPs but ${intent.wan_base_cidr} only provides ${wanBase.capacity}.`,
    );
  let wcur = wanBase.network;
  const wan: WanLink[] = linkDefs.map((d) => {
    const subnet = buildSubnet({ zone: "Zone 4: ISP Core", vlan: null, name: d.id, hosts: 2, type: "WAN" }, wcur, 4);
    wcur += 4;
    return { ...d, subnet, ipA: intToIp(subnet.networkInt + 1), ipB: intToIp(subnet.networkInt + 2) };
  });

  const server = lan.find((s) => s.zone === "Zone 3: Server DMZ")!;
  const hqVlans = lan.filter((s) => s.type === "VLSM" && s.vlan !== null).sort((a, b) => a.vlan! - b.vlan!);
  const branches = intent.branches.map((b) => lan.find((s) => s.type === "FLSM" && s.name === b.name)!).filter(Boolean);

  const pureFlsmBlock = Math.max(...lan.map((s) => s.blockSize));
  const pureFlsmTotal = lan.length * pureFlsmBlock;
  const percentSaved = Math.round(((pureFlsmTotal - totalRequired) / pureFlsmTotal) * 100);

  return {
    intent,
    lan,
    wan,
    hqVlans,
    server,
    branches,
    efficiency: {
      totalLanRequired: totalRequired,
      lanCapacity: lanBase.capacity,
      freeIps: lanBase.capacity - totalRequired,
      pureFlsmTotal,
      percentSaved,
      utilizationPct: Math.round((totalRequired / lanBase.capacity) * 100),
    },
    wanFree: wanBase.capacity - linkDefs.length * 4,
  };
}

export function branchRouterName(name: string): string {
  return `Branch-${name.replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "")}-Router`;
}

export function serverIp(plan: CompiledPlan, offset: number): string {
  return intToIp(plan.server.networkInt + offset);
}
