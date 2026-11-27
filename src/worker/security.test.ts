import { describe, expect, test } from "bun:test";
import { consumeIpRateLimit } from "./middleware/rateLimit";
import { isSafePublicUrl, readBoundedHtmlResponse } from "./lib/unfurl";

describe("rateLimit", () => {
  test("allows requests up to capacity and blocks once exhausted until refill", () => {
    const opts = { bucket: `test_${Date.now()}`, capacity: 2, refillPerSec: 1 };
    const t0 = 1_000_000;

    expect(consumeIpRateLimit("203.0.113.10", opts, t0)).toEqual({ allowed: true });
    expect(consumeIpRateLimit("203.0.113.10", opts, t0)).toEqual({ allowed: true });

    const blocked = consumeIpRateLimit("203.0.113.10", opts, t0);
    expect(blocked.allowed).toBe(false);
    if (!blocked.allowed) {
      expect(blocked.retryAfterSec).toBeGreaterThanOrEqual(1);
    }

    // Different IP is unaffected
    expect(consumeIpRateLimit("203.0.113.11", opts, t0)).toEqual({ allowed: true });

    // Refills after 1s
    expect(consumeIpRateLimit("203.0.113.10", opts, t0 + 1000)).toEqual({ allowed: true });
  });
});

describe("isSafePublicUrl", () => {
  test("allows standard public https and http URLs", () => {
    expect(isSafePublicUrl("https://example.com/article")?.hostname).toBe("example.com");
    expect(isSafePublicUrl("http://93.184.216.34/page")?.hostname).toBe("93.184.216.34");
  });

  test("blocks localhost, private networks, credentials, and non-canonical IP encodings", () => {
    const blocked = [
      "http://localhost:8787/api",
      "http://127.0.0.1/admin",
      "http://10.0.0.1/",
      "http://169.254.169.254/latest/meta-data/",
      "http://172.16.0.1/",
      "http://192.168.1.1/",
      "http://198.51.100.1/",
      "http://224.0.0.1/",
      "http://2130706433/",
      "http://0x7f000001/",
      "http://0177.0.0.1/",
      "http://[::]/",
      "http://[::1]/",
      "http://[fe80::1]/",
      "https://user:pass@example.com/",
      "file:///etc/passwd",
    ];
    for (const url of blocked) {
      expect(isSafePublicUrl(url)).toBeNull();
    }
  });
});

describe("readBoundedHtmlResponse", () => {
  test("truncates response body to maxBytes", async () => {
    const bigText = "a".repeat(1024);
    const res = new Response(bigText, {
      status: 200,
      headers: { "Content-Type": "text/html" },
    });
    const bounded = await readBoundedHtmlResponse(res, 256);
    const out = await bounded.text();
    expect(out.length).toBe(256);
    expect(bounded.headers.get("Content-Type")).toBe("text/html");
  });
});
