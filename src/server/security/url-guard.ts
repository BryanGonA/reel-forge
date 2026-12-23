import { lookup } from "node:dns/promises";
import http from "node:http";
import https from "node:https";
import { isIP } from "node:net";
import { brotliDecompressSync, gunzipSync, inflateSync } from "node:zlib";

const MAX_REDIRECTS = 5;
const DEFAULT_TIMEOUT_MS = 14_000;
const DEFAULT_MAX_BYTES = 2 * 1024 * 1024; // 2 MB

const BROWSER_USER_AGENT =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

export function normalizePublicUrlInput(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return trimmed;
  // Preserve explicit schemes (including blocked ones like file:// or ftp://) for validation
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)) {
    return trimmed;
  }
  if (trimmed.startsWith("//")) {
    return `https:${trimmed}`;
  }
  return `https://${trimmed}`;
}

function decodeCompressedBody(
  body: Buffer,
  contentEncoding: string | undefined,
  maxBytes: number,
): Buffer {
  const enc = (contentEncoding || "").trim().toLowerCase();
  if (!enc || enc === "identity" || body.byteLength === 0) return body;
  try {
    if (enc.includes("br")) {
      return brotliDecompressSync(body, { maxOutputLength: maxBytes });
    }
    if (enc.includes("gzip")) {
      return gunzipSync(body, { maxOutputLength: maxBytes });
    }
    if (enc.includes("deflate")) {
      return inflateSync(body, { maxOutputLength: maxBytes });
    }
  } catch {
    throw new Error("Remote response failed decompression or exceeded size limit.");
  }
  return body;
}

function parseIpv4Parts(ip: string): [number, number, number, number] | null {
  const parts = ip.split(".");
  if (parts.length !== 4) return null;
  const nums = parts.map((p) => (/^\d+$/.test(p) ? Number(p) : NaN));
  if (nums.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return null;
  return [nums[0]!, nums[1]!, nums[2]!, nums[3]!];
}

function isPrivateIpv4Parts(a: number, b: number, _c: number, _d: number): boolean {
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
  if (a === 169 && b === 254) return true; // Link-local / cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // RFC1918
  if (a === 192 && b === 168) return true; // RFC1918
  if (a === 192 && b === 0) return true; // IETF protocol / TEST-NET-1
  if (a === 198 && (b === 18 || b === 19)) return true; // Benchmarking
  if (a >= 224) return true; // Multicast / reserved
  return false;
}

function parseIpv6Hextets(raw: string): number[] | null {
  // Strip optional zone ID (e.g. %en0)
  const clean = raw.split("%")[0]!.trim().toLowerCase();
  if (!clean) return null;

  let working = clean;
  // Convert trailing embedded dotted-quad IPv4 (e.g. ::ffff:127.0.0.1) into two hextets
  const lastColon = working.lastIndexOf(":");
  if (lastColon !== -1 && working.slice(lastColon + 1).includes(".")) {
    const v4 = parseIpv4Parts(working.slice(lastColon + 1));
    if (!v4) return null;
    const hi = ((v4[0] << 8) | v4[1]).toString(16);
    const lo = ((v4[2] << 8) | v4[3]).toString(16);
    working = `${working.slice(0, lastColon)}:${hi}:${lo}`;
  }

  const halves = working.split("::");
  if (halves.length > 2) return null;

  const parseSide = (side: string): number[] | null => {
    if (!side) return [];
    const tokens = side.split(":");
    const out: number[] = [];
    for (const token of tokens) {
      if (!/^[0-9a-f]{1,4}$/.test(token)) return null;
      out.push(Number.parseInt(token, 16));
    }
    return out;
  };

  const left = parseSide(halves[0] ?? "");
  if (!left) return null;

  if (halves.length === 1) {
    return left.length === 8 ? left : null;
  }

  const right = parseSide(halves[1] ?? "");
  if (!right) return null;

  const missing = 8 - (left.length + right.length);
  if (missing < 1) return null;

  return [...left, ...Array<number>(missing).fill(0), ...right];
}

export function isPrivateOrReservedIp(ip: string): boolean {
  const clean = ip.trim().toLowerCase();
  const stripped =
    clean.startsWith("[") && clean.endsWith("]") ? clean.slice(1, -1) : clean;
  const family = isIP(stripped.split("%")[0] ?? stripped);

  if (family === 4) {
    const parts = parseIpv4Parts(stripped);
    if (!parts) return true;
    return isPrivateIpv4Parts(parts[0], parts[1], parts[2], parts[3]);
  }

  if (family === 6) {
    const h = parseIpv6Hextets(stripped);
    if (!h) return true;

    const isAllZero = h.every((x) => x === 0);
    if (isAllZero) return true; // :: unspecified

    const isLoopback =
      h[0] === 0 &&
      h[1] === 0 &&
      h[2] === 0 &&
      h[3] === 0 &&
      h[4] === 0 &&
      h[5] === 0 &&
      h[6] === 0 &&
      h[7] === 1;
    if (isLoopback) return true; // ::1

    if ((h[0]! & 0xfe00) === 0xfc00) return true; // fc00::/7 ULA
    if ((h[0]! & 0xffc0) === 0xfe80) return true; // fe80::/10 Link-local
    if ((h[0]! & 0xff00) === 0xff00) return true; // ff00::/8 Multicast
    if (h[0] === 0x0100 && h[1] === 0 && h[2] === 0 && h[3] === 0) return true; // 100::/64 Discard
    if (h[0] === 0x2001 && h[1] === 0x0db8) return true; // Documentation

    // IPv4-mapped (::ffff:0:0/96) — covers both ::ffff:127.0.0.1 and WHATWG ::ffff:7f00:1
    const isV4Mapped =
      h[0] === 0 && h[1] === 0 && h[2] === 0 && h[3] === 0 && h[4] === 0 && h[5] === 0xffff;
    // IPv4-translated (::ffff:0:0:0/96)
    const isV4Translated =
      h[0] === 0 && h[1] === 0 && h[2] === 0 && h[3] === 0 && h[4] === 0xffff && h[5] === 0;
    // NAT64 well-known (64:ff9b::/96) & local-use (64:ff9b:1::/48)
    const isNat64WellKnown =
      h[0] === 0x0064 && h[1] === 0xff9b && h[2] === 0 && h[3] === 0 && h[4] === 0 && h[5] === 0;
    const isNat64Local = h[0] === 0x0064 && h[1] === 0xff9b && h[2] === 1;

    if (isNat64Local) return true;
    if (isV4Mapped || isV4Translated || isNat64WellKnown) {
      const a = (h[6]! >> 8) & 0xff;
      const b = h[6]! & 0xff;
      const c = (h[7]! >> 8) & 0xff;
      const d = h[7]! & 0xff;
      return isPrivateIpv4Parts(a, b, c, d);
    }

    // Legacy IPv4-compatible (::/96)
    const isV4Compat =
      h[0] === 0 && h[1] === 0 && h[2] === 0 && h[3] === 0 && h[4] === 0 && h[5] === 0;
    if (isV4Compat) return true;

    return false;
  }

  return true;
}

export function assertLocalVoiceStudioUrl(rawUrl: string): string {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error("VOICESTUDIO_URL must be a valid local URL.");
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error("VOICESTUDIO_URL must use http:// or https://.");
  }
  if (parsed.username || parsed.password) {
    throw new Error("VOICESTUDIO_URL must not contain credentials.");
  }
  const host = parsed.hostname.toLowerCase().replace(/\.+$/, "");
  if (host !== "localhost" && host !== "127.0.0.1" && host !== "[::1]" && host !== "::1") {
    throw new Error("VOICESTUDIO_URL must point to localhost or 127.0.0.1.");
  }
  return parsed.origin;
}

export interface ValidatedPublicTarget {
  url: URL;
  pinnedAddress: string;
  pinnedFamily: 4 | 6;
}

export async function resolveAndValidatePublicUrl(
  rawUrl: string,
  dnsLookup: typeof lookup = lookup,
): Promise<ValidatedPublicTarget> {
  let parsed: URL;
  try {
    parsed = new URL(normalizePublicUrlInput(rawUrl));
  } catch {
    throw new Error("Invalid URL format.");
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error("Only http:// and https:// URLs are allowed.");
  }

  if (parsed.username || parsed.password) {
    throw new Error("URLs with embedded credentials are not allowed.");
  }

  const host = parsed.hostname.toLowerCase().replace(/\.+$/, "");
  if (
    !host ||
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal")
  ) {
    throw new Error("Local or private hostnames are not allowed.");
  }

  const strippedHost = host.startsWith("[") && host.endsWith("]") ? host.slice(1, -1) : host;
  const ipFamily = isIP(strippedHost);
  if (ipFamily === 4 || ipFamily === 6) {
    if (isPrivateOrReservedIp(strippedHost)) {
      throw new Error("Private or loopback IP addresses are not allowed.");
    }
    return { url: parsed, pinnedAddress: strippedHost, pinnedFamily: ipFamily };
  }

  const records = await dnsLookup(strippedHost, { all: true });
  if (records.length === 0) {
    throw new Error("Hostname could not be resolved.");
  }

  for (const record of records) {
    if (isPrivateOrReservedIp(record.address)) {
      throw new Error("URL resolves to a private or reserved IP address.");
    }
  }

  const primary = records[0]!;
  return {
    url: parsed,
    pinnedAddress: primary.address,
    pinnedFamily: primary.family === 6 ? 6 : 4,
  };
}

export async function assertSafePublicUrl(
  rawUrl: string,
  dnsLookup: typeof lookup = lookup,
): Promise<URL> {
  const { url } = await resolveAndValidatePublicUrl(rawUrl, dnsLookup);
  return url;
}

export function pinnedHttpGet(
  target: ValidatedPublicTarget,
  maxBytes: number,
  timeoutMs: number,
): Promise<{
  status: number;
  location: string | null;
  contentType: string;
  body: Buffer;
}> {
  return new Promise((resolve, reject) => {
    const isHttps = target.url.protocol === "https:";
    const transport = isHttps ? https : http;
    const bareHost = target.url.hostname.replace(/^\[|\]$/g, "");
    const req = transport.request(
      {
        protocol: target.url.protocol,
        hostname: bareHost,
        port: target.url.port || (isHttps ? 443 : 80),
        path: `${target.url.pathname}${target.url.search}`,
        method: "GET",
        headers: {
          Host: target.url.host,
          "User-Agent": BROWSER_USER_AGENT,
          Accept: "text/html,application/json,application/xhtml+xml;q=0.9,*/*;q=0.8",
          "Accept-Language": "es-419,es;q=0.9,en;q=0.8",
          "Accept-Encoding": "gzip, deflate, br",
        },
        servername: isHttps && isIP(bareHost) === 0 ? bareHost : undefined,
        // Pin DNS resolution to the pre-validated IP to prevent DNS rebinding TOCTOU
        lookup: (_hostname, opts, cb) => {
          if (typeof opts === "object" && opts !== null && "all" in opts && opts.all) {
            (
              cb as unknown as (
                err: NodeJS.ErrnoException | null,
                addresses: Array<{ address: string; family: number }>,
              ) => void
            )(null, [{ address: target.pinnedAddress, family: target.pinnedFamily }]);
            return;
          }
          cb(null, target.pinnedAddress, target.pinnedFamily);
        },
        timeout: timeoutMs,
      },
      (res) => {
        const status = res.statusCode ?? 0;
        const location = typeof res.headers.location === "string" ? res.headers.location : null;
        const contentType =
          typeof res.headers["content-type"] === "string" ? res.headers["content-type"] : "";

        if (status >= 300 && status < 400) {
          res.resume();
          resolve({ status, location, contentType, body: Buffer.alloc(0) });
          return;
        }

        const contentLength = Number(res.headers["content-length"] ?? "0");
        if (Number.isFinite(contentLength) && contentLength > maxBytes) {
          res.destroy();
          reject(new Error("Remote response exceeds maximum allowed size."));
          return;
        }

        const chunks: Buffer[] = [];
        let total = 0;

        res.on("data", (chunk: Buffer | string) => {
          const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
          total += buf.byteLength;
          if (total > maxBytes) {
            res.destroy();
            reject(new Error("Remote response exceeded size limit while reading."));
            return;
          }
          chunks.push(buf);
        });

        res.on("end", () => {
          try {
            const rawBody = Buffer.concat(chunks);
            const contentEncoding =
              typeof res.headers["content-encoding"] === "string"
                ? res.headers["content-encoding"]
                : undefined;
            const decoded = decodeCompressedBody(rawBody, contentEncoding, maxBytes);
            resolve({ status, location, contentType, body: decoded });
          } catch (err) {
            reject(err);
          }
        });

        res.on("error", reject);
      },
    );

    req.on("timeout", () => {
      req.destroy(new Error("Remote request timed out."));
    });
    req.on("error", reject);
    req.end();
  });
}

export async function safeFetchPublicText(
  rawUrl: string,
  options?: {
    maxBytes?: number;
    timeoutMs?: number;
    fetchImpl?: typeof fetch;
    dnsLookup?: typeof lookup;
  },
): Promise<{ finalUrl: string; contentType: string; text: string }> {
  const maxBytes = options?.maxBytes ?? DEFAULT_MAX_BYTES;
  const timeoutMs = options?.timeoutMs ?? DEFAULT_TIMEOUT_MS;

  let current = await resolveAndValidatePublicUrl(rawUrl, options?.dnsLookup);

  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    if (options?.fetchImpl) {
      const response = await options.fetchImpl(current.url.toString(), {
        method: "GET",
        redirect: "manual",
        headers: {
          "User-Agent": BROWSER_USER_AGENT,
          Accept: "text/html,application/json,application/xhtml+xml;q=0.9,*/*;q=0.8",
          "Accept-Language": "es-419,es;q=0.9,en;q=0.8",
        },
        signal: AbortSignal.timeout(timeoutMs),
      });

      if (response.status >= 300 && response.status < 400) {
        const location = response.headers.get("location");
        if (!location || hop === MAX_REDIRECTS) {
          throw new Error("Too many redirects while fetching URL.");
        }
        const nextUrl = new URL(location, current.url).toString();
        current = await resolveAndValidatePublicUrl(nextUrl, options?.dnsLookup);
        continue;
      }

      if (!response.ok) {
        throw new Error(`Remote server returned HTTP ${response.status}.`);
      }

      const contentLength = Number(response.headers.get("content-length") ?? "0");
      if (Number.isFinite(contentLength) && contentLength > maxBytes) {
        throw new Error("Remote response exceeds maximum allowed size.");
      }

      const reader = response.body?.getReader();
      if (!reader) {
        return {
          finalUrl: current.url.toString(),
          contentType: response.headers.get("content-type") ?? "",
          text: "",
        };
      }

      const chunks: Uint8Array[] = [];
      let total = 0;
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (!value) continue;
          total += value.byteLength;
          if (total > maxBytes) {
            await reader.cancel();
            throw new Error("Remote response exceeded size limit while reading.");
          }
          chunks.push(value);
        }
      } finally {
        reader.releaseLock();
      }

      const merged = new Uint8Array(total);
      let offset = 0;
      for (const chunk of chunks) {
        merged.set(chunk, offset);
        offset += chunk.byteLength;
      }

      return {
        finalUrl: current.url.toString(),
        contentType: response.headers.get("content-type") ?? "",
        text: new TextDecoder().decode(merged),
      };
    }

    const res = await pinnedHttpGet(current, maxBytes, timeoutMs);
    if (res.status >= 300 && res.status < 400) {
      if (!res.location || hop === MAX_REDIRECTS) {
        throw new Error("Too many redirects while fetching URL.");
      }
      const nextUrl = new URL(res.location, current.url).toString();
      current = await resolveAndValidatePublicUrl(nextUrl, options?.dnsLookup);
      continue;
    }

    if (res.status < 200 || res.status >= 300) {
      throw new Error(`Remote server returned HTTP ${res.status}.`);
    }

    return {
      finalUrl: current.url.toString(),
      contentType: res.contentType,
      text: res.body.toString("utf8"),
    };
  }

  throw new Error("Failed to fetch URL.");
}
