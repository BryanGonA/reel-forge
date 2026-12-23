import http from "node:http";
import type { AddressInfo } from "node:net";
import { gzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import {
  assertLocalVoiceStudioUrl,
  assertSafePublicUrl,
  isPrivateOrReservedIp,
  normalizePublicUrlInput,
  pinnedHttpGet,
  resolveAndValidatePublicUrl,
  safeFetchPublicText,
} from "../src/server/security/url-guard.ts";

describe("isPrivateOrReservedIp", () => {
  it("blocks IPv4 loopback, RFC1918, CGNAT, link-local metadata, and multicast", () => {
    const blocked = [
      "0.0.0.0",
      "127.0.0.1",
      "10.0.0.5",
      "100.64.0.1",
      "169.254.169.254",
      "172.16.0.1",
      "172.31.255.254",
      "192.168.1.10",
      "224.0.0.1",
      "255.255.255.255",
    ];
    for (const ip of blocked) {
      expect(isPrivateOrReservedIp(ip), `expected ${ip} blocked`).toBe(true);
    }
  });

  it("blocks IPv6 loopback, expanded forms, ULA, link-local, multicast, NAT64, and hex/dotted IPv4-mapped addresses", () => {
    const blocked = [
      "::1",
      "::",
      "0:0:0:0:0:0:0:1",
      "fc00::1",
      "fd12:3456::1",
      "fe80::1",
      "ff02::1",
      "::ffff:127.0.0.1",
      "::ffff:7f00:1",
      "::ffff:169.254.169.254",
      "::ffff:a9fe:a9fe",
      "::ffff:10.0.0.1",
      "::ffff:0:127.0.0.1",
      "64:ff9b::127.0.0.1",
      "64:ff9b::7f00:1",
      "64:ff9b:1::1",
    ];
    for (const ip of blocked) {
      expect(isPrivateOrReservedIp(ip), `expected ${ip} blocked`).toBe(true);
    }
  });

  it("allows public IPv4 and IPv6 addresses", () => {
    expect(isPrivateOrReservedIp("1.1.1.1")).toBe(false);
    expect(isPrivateOrReservedIp("8.8.8.8")).toBe(false);
    expect(isPrivateOrReservedIp("2606:4700:4700::1111")).toBe(false);
    expect(isPrivateOrReservedIp("::ffff:1.1.1.1")).toBe(false);
    expect(isPrivateOrReservedIp("::ffff:101:101")).toBe(false);
  });
});

describe("assertSafePublicUrl, DNS pinning & safeFetchPublicText", () => {
  const publicDns = (async () => [{ address: "93.184.216.34", family: 4 }]) as never;
  const privateDns = (async () => [{ address: "192.168.1.25", family: 4 }]) as never;

  it("rejects non-HTTP(S), credentials, localhost/subdomains/trailing-dot, and IPv4-mapped IPv6 URLs", async () => {
    const badUrls = [
      "file:///etc/passwd",
      "ftp://example.com/file",
      "https://user:pass@example.com/",
      "http://localhost:3001/api/health",
      "http://localhost.:3001/api/health",
      "http://app.localhost:3001/",
      "http://myservice.local/",
      "http://metadata.internal/",
      "http://127.0.0.1:3001/",
      "http://169.254.169.254/latest/meta-data/",
      "http://[::1]:3001/",
      "http://[0:0:0:0:0:0:0:1]:3001/",
      "http://[::ffff:127.0.0.1]:3001/api/health",
      "http://[::ffff:169.254.169.254]/latest/meta-data/",
      "http://[::ffff:7f00:1]:3001/",
      "http://[64:ff9b::169.254.169.254]/",
    ];
    for (const bad of badUrls) {
      await expect(assertSafePublicUrl(bad, publicDns), `expected ${bad} rejected`).rejects.toThrow();
    }
  });

  it("returns validated pinnedAddress and pinnedFamily to prevent DNS rebinding", async () => {
    const resolved = await resolveAndValidatePublicUrl("https://example.com/catalog", publicDns);
    expect(resolved.pinnedAddress).toBe("93.184.216.34");
    expect(resolved.pinnedFamily).toBe(4);
  });

  it("rejects hostnames that resolve to private IPs", async () => {
    await expect(assertSafePublicUrl("https://evil.example.com/", privateDns)).rejects.toThrow(
      /private or reserved/i,
    );
  });

  it("blocks redirects to private IP targets", async () => {
    const fakeFetch: typeof fetch = async () =>
      new Response(null, {
        status: 302,
        headers: { location: "http://169.254.169.254/latest/meta-data/" },
      });

    await expect(
      safeFetchPublicText("https://example.com/start", {
        fetchImpl: fakeFetch,
        dnsLookup: publicDns,
      }),
    ).rejects.toThrow(/private|loopback/i);
  });

  it("rejects oversized responses and allows normal public HTML", async () => {
    const bigFetch: typeof fetch = async () =>
      new Response("A".repeat(2048), {
        status: 200,
        headers: { "content-type": "text/html" },
      });

    await expect(
      safeFetchPublicText("https://example.com/big", {
        maxBytes: 512,
        fetchImpl: bigFetch,
        dnsLookup: publicDns,
      }),
    ).rejects.toThrow(/size limit|exceeds/i);

    const okFetch: typeof fetch = async () =>
      new Response("<html><title>Test Store</title></html>", {
        status: 200,
        headers: { "content-type": "text/html; charset=utf-8" },
      });

    const result = await safeFetchPublicText("https://example.com/shop", {
      fetchImpl: okFetch,
      dnsLookup: publicDns,
    });
    expect(result.finalUrl).toBe("https://example.com/shop");
    expect(result.text).toContain("Test Store");
  });

  it("auto-normalizes schemeless public domains while still blocking local/private URLs", async () => {
    expect(normalizePublicUrlInput("shop.example.com/custom-stickers")).toBe(
      "https://shop.example.com/custom-stickers",
    );
    expect(normalizePublicUrlInput("file:///etc/passwd")).toBe("file:///etc/passwd");
    const resolved = await resolveAndValidatePublicUrl("example.com/shop", publicDns);
    expect(resolved.url.toString()).toBe("https://example.com/shop");
    await expect(assertSafePublicUrl("localhost:3001/api/health", publicDns)).rejects.toThrow();
    await expect(assertSafePublicUrl("127.0.0.1:3001", publicDns)).rejects.toThrow();
  });

  it("executes real pinnedHttpGet over Node http.request with gzip decompression and custom lookup", async () => {
    let seenHost = "";
    const srv = http.createServer((req, res) => {
      seenHost = req.headers.host ?? "";
      const gz = gzipSync(Buffer.from("<html><title>Pinned Gzip OK</title></html>", "utf8"));
      res.writeHead(200, {
        "Content-Type": "text/html; charset=utf-8",
        "Content-Encoding": "gzip",
      });
      res.end(gz);
    });
    await new Promise<void>((resolve) => srv.listen(0, "127.0.0.1", () => resolve()));
    try {
      const addr = srv.address() as AddressInfo;
      const result = await pinnedHttpGet(
        {
          url: new URL(`http://store.example.test:${addr.port}/hello`),
          pinnedAddress: "127.0.0.1",
          pinnedFamily: 4,
        },
        64 * 1024,
        5_000,
      );
      expect(result.status).toBe(200);
      expect(result.body.toString("utf8")).toContain("Pinned Gzip OK");
      expect(seenHost).toBe(`store.example.test:${addr.port}`);
    } finally {
      await new Promise<void>((resolve) => srv.close(() => resolve()));
    }
  });

  it("validates VOICESTUDIO_URL strictly to localhost/loopback without credentials", () => {
    expect(assertLocalVoiceStudioUrl("http://localhost:3900")).toBe("http://localhost:3900");
    expect(assertLocalVoiceStudioUrl("http://127.0.0.1:3900/v1")).toBe("http://127.0.0.1:3900");
    expect(() => assertLocalVoiceStudioUrl("http://user:pass@localhost:3900")).toThrow(/credentials/i);
    expect(() => assertLocalVoiceStudioUrl("http://169.254.169.254/")).toThrow(/localhost/i);
    expect(() => assertLocalVoiceStudioUrl("https://evil.example.com")).toThrow(/localhost/i);
  });
});
