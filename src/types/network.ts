export type RoutingProtocol = "OSPFv2" | "RIPv2" | "STATIC";

export interface VlanIntent {
  id: number;
  name: string;
  hosts: number;
}

export interface BranchIntent {
  name: string;
  hosts: number;
}

export interface NetworkIntent {
  network_name: string;
  domain_name: string;
  lan_base_cidr: string;
  wan_base_cidr: string;
  routing_protocol: RoutingProtocol;
  ospf_process_id: number;
  ospf_area: number;
  security: {
    ospf_auth_key: string;
    enable_secret: string;
    passive_interface_default: boolean;
    ssh_hardening: boolean;
  };
  hq_vlans: VlanIntent[];
  branches: BranchIntent[];
  server_zone: {
    name: string;
    hosts: number;
    dhcp_offset: number;
    dns_offset: number;
    https_offset: number;
  };
}

export type SubnetType = "VLSM" | "FLSM" | "WAN";

export interface Subnet {
  zone: string;
  vlan: number | null;
  name: string;
  reqHosts: number;
  type: SubnetType;
  blockSize: number;
  prefix: number;
  network: string;
  networkInt: number;
  mask: string;
  wildcard: string;
  gateway: string;
  firstUsable: string;
  lastUsable: string;
  broadcast: string;
}

export interface WanLink {
  id: string;
  a: string;
  b: string;
  subnet: Subnet;
  ipA: string;
  ipB: string;
}

export interface Efficiency {
  totalLanRequired: number;
  lanCapacity: number;
  freeIps: number;
  pureFlsmTotal: number;
  percentSaved: number;
  utilizationPct: number;
}

export interface CompiledPlan {
  intent: NetworkIntent;
  lan: Subnet[]; // in allocation order
  wan: WanLink[];
  hqVlans: Subnet[];
  server: Subnet;
  branches: Subnet[];
  efficiency: Efficiency;
  wanFree: number;
}

export interface DeviceConfig {
  name: string;
  filename: string;
  kind: "router" | "switch" | "server";
  content: string;
}
