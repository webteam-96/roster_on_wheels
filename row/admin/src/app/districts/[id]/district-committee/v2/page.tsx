"use client";

/**
 * District Committee — V2 landing (dashboard palette).
 *
 * Mirrors `/districts/[id]/district-committee/page.tsx` (V1) 1:1 in behaviour;
 * only the visual chrome changes to match the new design language used on
 * `district-admin-dashboard/membership/page.tsx` (navy #17458f + gold #F7A81B).
 *
 * ?returnTo=<url> — every navigation button (back + module cards forward)
 * honours this. If absent, back falls through to /districts/{id}/dashboard,
 * and forward links carry no returnTo suffix.
 */

import { useState, useEffect } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { useRouter } from "@/lib/curtainRouter";
import { getDistrict } from "@/services/api";
import { Button as AgButton } from "@/components/base/buttons/button";
import { Users, UsersRound } from "@/components/icons";
import ProtectedRoute from "@/components/ProtectedRoute";
import { AgPage, AgCard } from "@/components/ag/AgUi";
import { PageHead, EmptyCard, ListSkeleton } from "@/app/districts/agAdminParts";

const COMMITTEE_MODULES = [
  { key: "committee", name: "District Committee", description: "Manage direct committee members", icon: "Users", route: "committee" },
  { key: "groups", name: "Group Committee", description: "Manage groups with members & sub-groups", icon: "UsersRound", route: "groups" },
];

function getIcon(iconName: string) {
  const map: Record<string, React.ReactNode> = {
    Users: <Users className="h-6 w-6" />,
    UsersRound: <UsersRound className="h-6 w-6" />,
  };
  return map[iconName] || <Users className="h-6 w-6" />;
}

export default function DistrictCommitteeV2Page() {
  const params = useParams();
  const districtId = Number(params.id);
  const router = useRouter();
  const searchParams = useSearchParams();
  const returnTo = searchParams.get("returnTo");
  const fallbackBack = `/districts/${districtId}/dashboard`;

  // Propagate returnTo forward so committee/groups sub-pages know where to
  // return the user after Save/Cancel.
  const suffix = returnTo ? `?returnTo=${encodeURIComponent(returnTo)}` : "";

  const [districtNumber, setDistrictNumber] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [navigatingKey, setNavigatingKey] = useState<string | null>(null);

  useEffect(() => {
    async function fetchData() {
      try {
        const district = await getDistrict(districtId);
        setDistrictNumber(district.districtNumber);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load data");
      } finally {
        setLoading(false);
      }
    }
    fetchData();
  }, [districtId]);

  return (
    <ProtectedRoute>
      <AgPage>
        <PageHead
          back={returnTo || fallbackBack}
          title={districtNumber ? `District ${districtNumber} committee` : "District committee"}
          lead="Two ways the district organises its committee: direct members, or groups with their own members and sub-groups."
        />

        {loading && <ListSkeleton rows={2} />}

        {error && <EmptyCard title="The committee could not load" text={error} />}

        {!loading && !error && (
          <div className="grid gap-4 md:grid-cols-2">
            {COMMITTEE_MODULES.map((mod) => (
              <AgCard key={mod.key} className="flex flex-col gap-4">
                <div className="flex items-center gap-3">
                  <span className="text-accent-700">{getIcon(mod.icon)}</span>
                  <h2 className="m-0 text-headline-semibold text-text-primary">{mod.name}</h2>
                </div>
                <p className="m-0 flex-1 text-body-regular text-text-secondary">{mod.description}</p>
                <div className="flex justify-end">
                  <AgButton size="small" disabled={navigatingKey === mod.key} onClick={() => { setNavigatingKey(mod.key); router.push(`/districts/${districtId}/district-committee/v2/${mod.route}${suffix}`); }}>
                    {navigatingKey === mod.key ? "Opening" : `Open ${mod.name.toLowerCase()}`}
                  </AgButton>
                </div>
              </AgCard>
            ))}
          </div>
        )}
      </AgPage>
    </ProtectedRoute>
  );
}
