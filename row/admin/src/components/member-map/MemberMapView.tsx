"use client";

/**
 * Member map for a club or a district: members who opted in (from the app) shown as a circle about 1 km wide around
 * their rounded point, never an address, and the clubs' meeting places as pins. Leaflet + OpenStreetMap tiles, the
 * same setup as MapPicker. Below the map, the same people listed by city.
 */

import { useEffect, useMemo, useRef, useState } from "react";
import { AgCard, AgSectionHead } from "@/components/ag/AgUi";
import ErrorAlert from "@/components/ErrorAlert";
import { Skeleton, TableSkeleton } from "@/components/dashboard/DashboardSkeleton";
import { getMemberMap, type MapScope, type MemberMap } from "@/services/api";
import { AgHero, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";

const LEAFLET = "https://unpkg.com/leaflet@1.9.4/dist";

/** Popup content built as DOM text, so names typed by members can never inject markup. */
function popup(lines: (string | null | undefined)[]) {
  const div = document.createElement("div");
  lines.filter(Boolean).forEach((t, i) => {
    const p = document.createElement(i === 0 ? "strong" : "div");
    p.textContent = t!;
    div.appendChild(p);
  });
  return div;
}

const meetingLine = (p: MemberMap["meetingPlaces"][number]) =>
  [p.meetingDay, p.meetingFromTime && (p.meetingToTime ? `${p.meetingFromTime} to ${p.meetingToTime}` : p.meetingFromTime)]
    .filter(Boolean).join(", ");

export default function MemberMapView({ scope, id }: { scope: MapScope; id: number }) {
  const [data, setData] = useState<MemberMap | null>(null);
  const [error, setError] = useState<string | null>(null);
  const box = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setData(null);
    getMemberMap(scope, id)
      .then(setData)
      .catch((err) => setError(err?.response?.data?.message || "Could not load the map."));
  }, [scope, id]);

  const hasPoints = !!data && (data.members.length > 0 || data.meetingPlaces.length > 0);

  useEffect(() => {
    if (!data || !hasPoints || !box.current) return;
    let map: any = null;
    let cancelled = false;
    (async () => {
      const L = (await import("leaflet")).default;
      if (!document.getElementById("leaflet-css")) {
        const link = document.createElement("link");
        link.id = "leaflet-css";
        link.rel = "stylesheet";
        link.href = `${LEAFLET}/leaflet.css`;
        document.head.appendChild(link);
      }
      // @ts-expect-error _getIconUrl is private in the Leaflet types; bundlers break Leaflet's default icon paths
      delete L.Icon.Default.prototype._getIconUrl;
      L.Icon.Default.mergeOptions({
        iconRetinaUrl: `${LEAFLET}/images/marker-icon-2x.png`,
        iconUrl: `${LEAFLET}/images/marker-icon.png`,
        shadowUrl: `${LEAFLET}/images/marker-shadow.png`,
      });
      if (cancelled || !box.current) return;
      const color = `hsl(${getComputedStyle(document.documentElement).getPropertyValue("--primary").trim()})`;
      map = L.map(box.current);
      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: "&copy; OpenStreetMap contributors",
        maxZoom: 16, // no street-level zoom: the points are approximate
      }).addTo(map);
      const bounds: [number, number][] = [];
      for (const m of data.members) {
        L.circle([m.latitude, m.longitude], { radius: 1000, color, weight: 1, fillOpacity: 0.25 })
          .bindPopup(popup([m.name, m.clubName, [m.area, m.city].filter(Boolean).join(", ")]))
          .addTo(map);
        bounds.push([m.latitude, m.longitude]);
      }
      for (const p of data.meetingPlaces) {
        L.marker([p.latitude, p.longitude])
          .bindPopup(popup([p.clubName, "Meeting place", p.meetingAddress, meetingLine(p)]))
          .addTo(map);
        bounds.push([p.latitude, p.longitude]);
      }
      map.fitBounds(bounds, { padding: [24, 24], maxZoom: 13 });
    })();
    return () => {
      cancelled = true;
      map?.remove();
    };
  }, [data, hasPoints]);

  const byCity = useMemo(() => {
    const groups = new Map<string, MemberMap["members"]>();
    for (const m of data?.members ?? []) {
      const key = m.city || "City not given";
      groups.set(key, [...(groups.get(key) ?? []), m]);
    }
    return [...groups.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [data]);

  const district = scope === "district";
  const clubsOnMap = new Set(data?.members.map((m) => m.clubName)).size;
  const hero = (
    <AgHero
      chips={<><HeroChip>{district ? "District" : "Club"}</HeroChip><HeroChip dot="#4ADE80">Opt-in only</HeroChip></>}
      title="Member map"
      lead={district
        ? "Members across the district by area, and where each club meets. Members choose in the app whether to appear, and only their approximate area is kept."
        : "Where your members are, by area. Members choose in the app whether to appear, and only their approximate area is kept."}
    >
      <HeroTile label="Members on the map" value={data ? data.members.length : "-"} sub="Opted in from the app" />
      <HeroTile label="Cities" value={data ? byCity.length : "-"} sub="Where those members live" />
      <HeroTile label="Meeting places" value={data ? data.meetingPlaces.length : "-"} sub="Pins with a location" />
      {district && <HeroTile label="Clubs with members" value={data ? clubsOnMap : "-"} sub="At least one member on the map" />}
    </AgHero>
  );

  if (!data && !error) {
    return (
      <div className="flex flex-col gap-5">
        {hero}
        <Skeleton className="h-[420px] w-full rounded-2lg" />
        <TableSkeleton rows={4} />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      {hero}
      {data && !hasPoints && (
        <AgCard className="grid gap-2">
          <h2 className="m-0 text-headline-semibold text-text-primary">Nothing on the map yet</h2>
          <p className="m-0 max-w-[640px] text-body-regular text-text-secondary">
            This page shows members who chose to share their area, as a circle about 1 km wide, and each club&apos;s meeting
            place as a pin. Members appear once they turn on &quot;show my area on the map&quot; in the app; clubs appear once
            their meeting place has a location in club settings.
          </p>
        </AgCard>
      )}

      {data && hasPoints && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <AgCard className="min-w-0 lg:col-span-8">
            <AgSectionHead title="Map"
              hint={`${data.members.length} members on the map, ${data.meetingPlaces.length} meeting places. Each circle is about 1 km wide: members show only their area, never their address.`} />
            <div ref={box} className="h-[420px] w-full overflow-hidden rounded-2lg border border-separator-border" aria-label="Map of members and meeting places" />
          </AgCard>
          <div className="flex min-w-0 flex-col gap-4 lg:col-span-4">
            <AgCard>
              <AgSectionHead title="Members by city" hint={`${byCity.length} ${byCity.length === 1 ? "city" : "cities"}`} />
              {byCity.length === 0 && <p className="m-0 text-body-regular text-text-secondary">No member has opted in yet.</p>}
              <ul className="m-0 flex list-none flex-col p-0">
                {byCity.map(([city, list]) => (
                  <li key={city} className="border-t border-separator-border py-3 first:border-t-0 first:pt-0">
                    <p className="m-0 flex items-baseline justify-between gap-3 text-body-semibold text-text-primary">
                      <span className="truncate">{city}</span><span className="tabular-nums text-text-secondary">{list.length}</span>
                    </p>
                    <p className="m-0 mt-0.5 text-body-2-medium text-text-secondary">
                      {list.map((m) => `${m.name}${m.area ? `, ${m.area}` : ""}${scope === "district" ? ` (${m.clubName})` : ""}`).join("; ")}
                    </p>
                  </li>
                ))}
              </ul>
            </AgCard>
            <AgCard>
              <AgSectionHead title="Meeting places" hint="Pins on the map" />
              {data.meetingPlaces.length === 0 && <p className="m-0 text-body-regular text-text-secondary">No club has a meeting place on the map yet.</p>}
              <ul className="m-0 flex list-none flex-col p-0">
                {data.meetingPlaces.map((p) => (
                  <li key={p.clubId} className="border-t border-separator-border py-3 first:border-t-0 first:pt-0">
                    <p className="m-0 text-body-semibold text-text-primary">{p.clubName}</p>
                    {p.meetingAddress && <p className="m-0 text-body-2-medium text-text-secondary">{p.meetingAddress}</p>}
                    {meetingLine(p) && <p className="m-0 text-body-2-medium text-text-secondary">{meetingLine(p)}</p>}
                  </li>
                ))}
              </ul>
            </AgCard>
          </div>
        </div>
      )}

      <ErrorAlert open={!!error} title="Could not load the map" description={error || ""} onOk={() => setError(null)} />
    </div>
  );
}
