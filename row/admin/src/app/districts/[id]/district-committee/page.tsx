"use client";

import { useState, useEffect } from "react";
import { useParams } from "next/navigation";
import { useRouter } from "@/lib/curtainRouter";
import { getDistrict } from "@/services/api";
import { Users, UsersRound } from "@/components/icons";
import { AgCard, AgPage } from "@/components/ag/AgUi";
import { Button as AgButton } from "@/components/base/buttons/button";
import { EmptyCard, ListSkeleton, PageHead } from "@/app/districts/agAdminParts";
import ProtectedRoute from "@/components/ProtectedRoute";

const COMMITTEE_MODULES = [
  { key: "committee", name: "District Committee", description: "Manage direct committee members", icon: "Users", route: "committee" },
  { key: "groups", name: "Group Committee", description: "Manage groups with members & sub-groups", icon: "UsersRound", route: "groups" },
];

function getIcon(iconName: string) {
  const map: Record<string, React.ReactNode> = {
    Users: <Users className="h-10 w-10 text-primary" />,
    UsersRound: <UsersRound className="h-10 w-10 text-primary" />,
  };
  return map[iconName] || <Users className="h-10 w-10 text-primary" />;
}

export default function DistrictCommitteePage() {
  const params = useParams();
  const districtId = Number(params.id);
  const router = useRouter();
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
          back={`/districts/${districtId}/dashboard`}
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
                  <AgButton size="small" disabled={navigatingKey === mod.key} onClick={() => { setNavigatingKey(mod.key); router.push(`/districts/${districtId}/district-committee/${mod.route}`); }}>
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
