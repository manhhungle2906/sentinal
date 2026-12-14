import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const configPath = resolve(process.cwd(), "vite.config.ts");
const configSource = readFileSync(configPath, "utf8");

describe("the dev server proxy", () => {
  it("proxies the API and the ingestion routes", () => {
    expect(configSource).toContain('"/api"');
    expect(configSource).toContain('"/ingest"');
  });

  it("keeps the browser Host header so the same-origin check passes", () => {
    const origins = [...configSource.matchAll(/changeOrigin:\s*(true|false)/g)].map(
      (match) => match[1],
    );

    expect(origins.length).toBeGreaterThan(0);
    expect(origins).not.toContain("true");
    for (const origin of origins) {
      expect(origin).toBe("false");
    }
  });
});
