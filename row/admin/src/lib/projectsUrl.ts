// The Projects hub's view in the address bar: ?q=&area=&year=&state=&district=&club=&page=
// Parsed on the server (app/(site)/projects/page.tsx) for the first render, and again on
// the client from window.location: the hub rewrites the URL with history.replaceState,
// which Next's router cache never sees, so coming Back from a project would otherwise
// re-render from the ORIGINAL server props and drop every filter picked since.

export type HubUrlState = {
  q?: string;
  area?: string;
  state?: string;
  district?: number;
  club?: number;
  year?: number;
  page?: number;
  sort?: HubSort;
  view?: "list";
};

export type HubSort = "newest" | "oldest" | "cost" | "beneficiaries";
const SORTS: HubSort[] = ["newest", "oldest", "cost", "beneficiaries"];

export function parseHubParams(get: (key: string) => string | string[] | null | undefined): HubUrlState {
  const one = (k: string) => {
    const v = get(k);
    return typeof v === "string" && v.trim() ? v.trim() : undefined;
  };
  // Positive integer ids only; anything else in a hand-edited URL is ignored.
  const id = (k: string) => {
    const n = Number(one(k));
    return Number.isInteger(n) && n > 0 ? n : undefined;
  };
  return {
    q: one("q")?.slice(0, 200),
    area: one("area"),
    state: one("state"),
    district: id("district"),
    club: id("club"),
    year: id("year"),
    page: id("page"),
    sort: SORTS.find((x) => x === one("sort")),
    view: one("view") === "list" ? "list" : undefined,
  };
}
