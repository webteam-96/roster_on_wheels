// Search-scoped filter counts for the public Projects page: forwards to the API's
// one-scan GET project-stats/facets (same filter + search SQL as the listing and the
// stat strip, so the counts describe exactly those projects).
//
// Lives under /site-data, not /api — IIS hands every /api/* path to the .NET app.

import { NextRequest, NextResponse } from "next/server";

const API_BASE = process.env.PROJECTS_API_BASE ?? process.env.NEXT_PUBLIC_API_ORIGIN ?? "";
const ID_FILTERS = ["yearId", "districtId", "clubId", "areaOfFocusId"] as const;

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const q = sp.get("q")?.trim() ?? "";
  // Facets exist to scope a SEARCH; the unsearched lists come from the regular stats
  // endpoints (and the snapshot), so refuse rather than scan every project.
  if (!/[\p{L}\p{N}].*[\p{L}\p{N}].*[\p{L}\p{N}]/u.test(q) || q.length > 200) {
    return NextResponse.json({ message: "q must contain 3 to 200 characters, at least 3 letters or digits." }, { status: 400 });
  }

  const base = new URLSearchParams({ q });
  for (const key of ID_FILTERS) {
    const v = sp.get(key);
    if (v === null || v === "") continue;
    if (!/^\d{1,9}$/.test(v)) return NextResponse.json({ message: `${key} must be a number.` }, { status: 400 });
    base.set(key, v);
  }
  const state = sp.get("state")?.trim();
  if (state) {
    if (state.length > 100) return NextResponse.json({ message: "state is too long." }, { status: 400 });
    base.set("state", state);
  }

  try {
    const res = await fetch(`${API_BASE}/api/public/project-stats/facets?${base}`, {
      next: { revalidate: 300 },
      signal: AbortSignal.timeout(30_000),
    });
    if (!res.ok) return NextResponse.json({ message: "Filter counts unavailable." }, { status: 502 });
    return NextResponse.json(await res.json(), {
      headers: { "cache-control": "public, max-age=300, stale-while-revalidate=3600" },
    });
  } catch {
    return NextResponse.json({ message: "Upstream API unreachable." }, { status: 502 });
  }
}
