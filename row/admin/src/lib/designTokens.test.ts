import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// Fellowship tokens (row/website/design.md) must reach every existing Tailwind class.
// Tailwind 4 keeps the theme in globals.css as `@theme { --<namespace>-<key>: value; }`.
const css = readFileSync(join(__dirname, "../app/globals.css"), "utf8");
const themeBlock = css.match(/@theme\s*\{([\s\S]*?)\n\}/)?.[1] ?? "";
const vars = new Map<string, string>();
for (const m of themeBlock.matchAll(/--([\w-]+):\s*([^;]+);/g)) vars.set(m[1], m[2].trim());
const v = (name: string) => vars.get(name)?.toLowerCase();
const c = (name: string, shade: string) => v(`color-${name}-${shade}`);

describe("Fellowship design tokens", () => {
  it("finds the @theme block", () => {
    expect(vars.size).toBeGreaterThan(100);
  });

  // Navy + gold (7 Dec 2026, modelled on the RIZones admin): blue-like families split by role instead of all one navy.
  it("maps indigo, violet and purple onto the navy ramp", () => {
    for (const name of ["blue", "indigo", "violet", "purple", "navy"]) {
      expect(c(name, "950")).toBe("#0b2a5e");
      expect(c(name, "700")).toBe("#17458f");
      expect(c(name, "50")).toBe("#eef3fb");
    }
  });

  it("maps sky and cyan to azure, teal to teal, pink and fuchsia to rose, lime to green", () => {
    for (const name of ["sky", "cyan"]) expect(c(name, "500")).toBe("#2f6fd6");
    expect(c("teal", "600")).toBe("#0d9488");
    for (const name of ["pink", "fuchsia"]) expect(c(name, "600")).toBe("#e11d48");
    expect(c("lime", "200")).toBe("#bbf7d0");
  });

  it("remaps the neutral family to slate ink", () => {
    for (const name of ["slate", "gray", "zinc", "neutral", "stone"]) {
      expect(c(name, "800")).toBe("#1e293b");
      expect(c(name, "50")).toBe("#f8fafc");
    }
  });

  it("maps yellow and orange to marigold and keeps the Tailwind 3 status colours", () => {
    expect(c("yellow", "500")).toBe("#f7a81b");
    expect(c("orange", "500")).toBe("#f7a81b");
    expect(c("green", "600")).toBe("#16a34a");
    expect(c("red", "600")).toBe("#dc2626");
    expect(c("amber", "500")).toBe("#f59e0b");
  });

  it("exposes the named design.md tokens", () => {
    expect(v("color-azure")).toBe("#17458f");
    expect(v("color-marigold")).toBe("#f7a81b");
    expect(v("color-ink")).toBe("#1b2c42");
    expect(v("color-white")).toBe("#fcfdfe"); // no pure white surfaces (FRONTEND-RULES #3)
  });

  it("turns drop shadows and decorative gradients off, v4 scale names included", () => {
    for (const k of ["2xs", "xs", "sm", "md", "lg", "xl", "2xl", "card", "soft", "lift", "glow-gold"]) {
      expect(v(`shadow-${k}`)).toBe("none");
    }
    for (const k of ["glow-warm", "royal-sheen", "mesh-light", "hero-radial", "event-card"]) {
      expect(v(`background-image-${k}`)).toBe("none");
    }
  });

  it("keeps each v3 radius class at its v3 size after the v4 rename", () => {
    expect(v("radius-xs")).toBe("calc(var(--radius) - 4px)"); // v3 rounded-sm
    expect(v("radius-sm")).toBe("0.25rem"); // v3 rounded
    expect(v("radius-lg")).toBe("var(--radius)");
  });
});
