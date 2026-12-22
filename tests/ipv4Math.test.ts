import { describe, expect, it } from "vitest";
import { intToIp, ipToInt, nextPowerOfTwo, parseCidr, prefixToMask, prefixToWildcard } from "../src/engine/ipv4Math";

describe("ipv4Math", () => {
  it("round-trips IPs", () => {
    expect(ipToInt("192.168.10.0")).toBe(3232238080);
    expect(intToIp(ipToInt("255.255.255.255"))).toBe("255.255.255.255");
    expect(intToIp(0)).toBe("0.0.0.0");
  });
  it("rejects bad IPs", () => {
    expect(() => ipToInt("256.1.1.1")).toThrow();
    expect(() => ipToInt("1.2.3")).toThrow();
  });
  it("computes masks and wildcards", () => {
    expect(prefixToMask(26)).toBe("255.255.255.192");
    expect(prefixToWildcard(26)).toBe("0.0.0.63");
    expect(prefixToMask(30)).toBe("255.255.255.252");
    expect(prefixToWildcard(24)).toBe("0.0.0.255");
    expect(prefixToMask(0)).toBe("0.0.0.0");
  });
  it("nextPowerOfTwo", () => {
    expect([1, 2, 3, 52, 64, 65].map(nextPowerOfTwo)).toEqual([1, 2, 4, 64, 64, 128]);
  });
  it("parseCidr checks boundaries", () => {
    expect(parseCidr("10.20.0.0/23").capacity).toBe(512);
    expect(() => parseCidr("10.20.1.0/23")).toThrow(/boundary/);
    expect(() => parseCidr("10.0.0.0/33")).toThrow();
    expect(() => parseCidr("garbage")).toThrow();
  });
});
