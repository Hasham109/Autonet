import type { NetworkIntent } from "../types/network";

export const PRESETS: Record<string, { label: string; intent: NetworkIntent }> = {
  enterprise: {
    label: "AutoNet Enterprise WAN",
    intent: {
      network_name: "AutoNet Enterprise WAN",
      domain_name: "autonet.local",
      lan_base_cidr: "192.168.10.0/24",
      wan_base_cidr: "10.10.10.0/24",
      routing_protocol: "OSPFv2",
      ospf_process_id: 1,
      ospf_area: 0,
      security: { ospf_auth_key: "AutoNetKey1", enable_secret: "Cisco@123", passive_interface_default: true, ssh_hardening: true },
      hq_vlans: [
        { id: 10, name: "Engineering", hosts: 50 },
        { id: 20, name: "Sales", hosts: 25 },
        { id: 30, name: "HR", hosts: 20 },
        { id: 40, name: "Management", hosts: 10 },
      ],
      branches: [
        { name: "Lahore", hosts: 12 },
        { name: "Karachi", hosts: 10 },
      ],
      server_zone: { name: "Server-DMZ", hosts: 10, dhcp_offset: 2, dns_offset: 3, https_offset: 4 },
    },
  },
  hospital: {
    label: "Smart Hospital Network",
    intent: {
      network_name: "Smart Hospital Network",
      domain_name: "smarthospital.local",
      lan_base_cidr: "172.16.10.0/24",
      wan_base_cidr: "10.20.20.0/24",
      routing_protocol: "OSPFv2",
      ospf_process_id: 1,
      ospf_area: 0,
      security: { ospf_auth_key: "HospKey#42", enable_secret: "Hosp@Secure1", passive_interface_default: true, ssh_hardening: true },
      hq_vlans: [
        { id: 10, name: "Emergency", hosts: 40 },
        { id: 20, name: "OPD", hosts: 50 },
        { id: 30, name: "Lab", hosts: 20 },
        { id: 40, name: "Pharmacy", hosts: 12 },
      ],
      branches: [
        { name: "Clinic-North", hosts: 12 },
        { name: "Clinic-South", hosts: 10 },
      ],
      server_zone: { name: "Server-DMZ", hosts: 10, dhcp_offset: 2, dns_offset: 3, https_offset: 4 },
    },
  },
  fintech: {
    label: "FinTech Bank & DR Core",
    intent: {
      network_name: "FinTech Bank & DR Core",
      domain_name: "fintech-bank.local",
      lan_base_cidr: "10.20.0.0/23",
      wan_base_cidr: "10.99.0.0/24",
      routing_protocol: "OSPFv2",
      ospf_process_id: 10,
      ospf_area: 0,
      security: { ospf_auth_key: "F1nT3chMD5", enable_secret: "B@nk$ecret9", passive_interface_default: true, ssh_hardening: true },
      hq_vlans: [
        { id: 10, name: "DevOps", hosts: 100 },
        { id: 20, name: "SOC", hosts: 60 },
        { id: 30, name: "Support", hosts: 80 },
        { id: 99, name: "Management", hosts: 20 },
      ],
      branches: [
        { name: "Islamabad", hosts: 30 },
        { name: "Karachi", hosts: 28 },
        { name: "DR-Site", hosts: 20 },
      ],
      server_zone: { name: "Server-DMZ", hosts: 20, dhcp_offset: 2, dns_offset: 3, https_offset: 4 },
    },
  },
};

export const DEFAULT_PRESET = "enterprise";
