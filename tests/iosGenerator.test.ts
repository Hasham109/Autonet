import { describe, expect, it } from "vitest";
import { compile } from "../src/engine/compiler";
import { generateConfigs } from "../src/engine/iosGenerator";
import { PRESETS } from "../src/data/presets";

const gen = (proto?: "OSPFv2" | "RIPv2" | "STATIC") => {
  const i = structuredClone(PRESETS.enterprise.intent);
  if (proto) i.routing_protocol = proto;
  const cfgs = generateConfigs(compile(i));
  return (n: string) => cfgs.find((c) => c.name === n)!.content;
};

describe("iosGenerator", () => {
  it("produces all devices", () => {
    const i = structuredClone(PRESETS.enterprise.intent);
    const names = generateConfigs(compile(i)).map((c) => c.name);
    expect(names).toEqual(["HQ-Router", "HQ-Core-SW", "ISP-Core-A", "ISP-Core-B", "ISP-Core-C", "Server-Router", "Branch-Lahore-Router", "Branch-Karachi-Router", "Server-GUI-Specs"]);
  });

  it("HQ-Router has secured OSPF + hardening + ROAS", () => {
    const c = gen()("HQ-Router");
    expect(c).toContain("area 0 authentication message-digest");
    expect(c).toContain("passive-interface default");
    expect(c).toContain("no passive-interface GigabitEthernet0/1");
    expect(c).toContain("ip ospf message-digest-key 1 md5 AutoNetKey1");
    expect(c).toContain("encapsulation dot1Q 10");
    expect(c).toContain("ip address 192.168.10.1 255.255.255.192");
    expect(c).toMatch(/ip helper-address 192\.168\.10\.\d+/);
    expect(c).toContain("network 192.168.10.0 0.0.0.63 area 0");
    expect(c).toContain("service password-encryption");
    expect(c).toContain("enable secret Cisco@123");
    expect(c).toContain("no ip domain-lookup");
    expect(c).toContain("transport input ssh");
    expect(c).toContain("crypto key generate rsa");
    expect(c.trimEnd().endsWith("end\nwrite memory")).toBe(true);
  });

  it("every interface block is closed with exit", () => {
    for (const k of ["OSPFv2", "RIPv2", "STATIC"] as const) {
      const f = gen(k);
      for (const n of ["HQ-Router", "ISP-Core-B", "Server-Router", "Branch-Lahore-Router", "HQ-Core-SW"]) {
        const lines = f(n).split("\n");
        lines.forEach((ln, idx) => {
          if (/^interface /.test(ln)) {
            let j = idx + 1;
            while (j < lines.length && /^ /.test(lines[j]) && lines[j].trim() !== "exit") j++;
            expect(lines[j]?.trim()).toBe("exit");
          }
        });
      }
    }
  });

  it("RIPv2 config", () => {
    const c = gen("RIPv2")("HQ-Router");
    expect(c).toContain("router rip");
    expect(c).toContain("version 2");
    expect(c).toContain("no auto-summary");
    expect(c).toContain("network 192.168.10.0");
    expect(c).not.toContain("authentication message-digest");
  });

  it("STATIC config has routes to remote LANs", () => {
    const c = gen("STATIC")("HQ-Router");
    expect(c).toContain("ip route ");
    expect(c).not.toContain("router ospf");
  });

  it("switch config", () => {
    const c = gen()("HQ-Core-SW");
    expect(c).toContain("vlan 10");
    expect(c).toContain("switchport port-security violation restrict");
    expect(c).toContain("switchport mode trunk");
    expect(c).toMatch(/shutdown/);
  });

  it("server GUI specs include DHCP, DNS A-record and HTTPS", () => {
    const c = gen()("Server-GUI-Specs");
    expect(c).toContain("DHCP");
    expect(c).toContain("autonet.local");
    expect(c).toContain("HTTPS: ON");
  });
});
