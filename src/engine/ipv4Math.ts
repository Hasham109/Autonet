/** Pure bitwise IPv4 helpers. All integers are unsigned 32-bit. */

export function ipToInt(ip: string): number {
  const parts = ip.trim().split(".");
  if (parts.length !== 4) throw new Error(`Invalid IPv4 address: "${ip}"`);
  let n = 0;
  for (const p of parts) {
    if (!/^\d{1,3}$/.test(p)) throw new Error(`Invalid IPv4 address: "${ip}"`);
    const o = Number(p);
    if (o > 255) throw new Error(`Invalid IPv4 address: "${ip}"`);
    n = n * 256 + o;
  }
  return n >>> 0;
}

export function intToIp(n: number): string {
  n = n >>> 0;
  return [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255].join(".");
}

export function prefixToMaskInt(prefix: number): number {
  if (prefix === 0) return 0;
  return (0xffffffff << (32 - prefix)) >>> 0;
}

export function prefixToMask(prefix: number): string {
  return intToIp(prefixToMaskInt(prefix));
}

export function prefixToWildcard(prefix: number): string {
  return intToIp(~prefixToMaskInt(prefix) >>> 0);
}

export function nextPowerOfTwo(n: number): number {
  let p = 1;
  while (p < n) p *= 2;
  return p;
}

export interface ParsedCidr {
  network: number;
  prefix: number;
  capacity: number;
}

export function parseCidr(cidr: string): ParsedCidr {
  const m = /^(\d{1,3}(?:\.\d{1,3}){3})\/(\d{1,2})$/.exec(cidr.trim());
  if (!m) throw new Error(`Invalid CIDR notation: "${cidr}"`);
  const prefix = Number(m[2]);
  if (prefix < 0 || prefix > 32) throw new Error(`Invalid prefix length in "${cidr}"`);
  const ip = ipToInt(m[1]);
  const mask = prefixToMaskInt(prefix);
  const network = (ip & mask) >>> 0;
  if (network !== ip) {
    throw new Error(`"${cidr}" is not on a network boundary (did you mean ${intToIp(network)}/${prefix}?)`);
  }
  return { network, prefix, capacity: Math.pow(2, 32 - prefix) };
}

export function blockToPrefix(blockSize: number): number {
  return 32 - Math.log2(blockSize);
}
