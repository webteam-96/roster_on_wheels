"use client";

import { useState, useEffect } from "react";
import { useParams } from "next/navigation";
import { useRouter } from "@/lib/curtainRouter";
import { getClub } from "@/services/api";
import { UserX, UserPlus } from "@/components/icons";
import RotaryLoader from "@/components/RotaryLoader";
import ProtectedRoute from "@/components/ProtectedRoute";
import { AgCard } from "@/components/ag/AgUi";
import { SaBack, SaFormHeader } from "@/components/sa/SaModuleKit";
import { ListPageSkeleton } from "@/components/row/AppKit";

const subModules = [
  {
    key: "terminated-members",
    name: "Terminated Members",
    description: "View members terminated from this club",
    icon: UserX,
  },
  {
    key: "potential-members",
    name: "Potential Members",
    description: "View potential members for this club",
    icon: UserPlus,
  },
];

export default function RotaryNetworkPage() {
  const params = useParams();
  const clubId = Number(params.id);
  const router = useRouter();
  const [clubName, setClubName] = useState("");
  const [loading, setLoading] = useState(true);
  const [navigatingKey, setNavigatingKey] = useState<string | null>(null);

  useEffect(() => {
    async function fetchClub() {
      try {
        const club = await getClub(clubId);
        setClubName(club.clubName);
      } catch {
        // ignore
      } finally {
        setLoading(false);
      }
    }
    fetchClub();
  }, [clubId]);

  return (
    <ProtectedRoute>
      <div className="flex flex-col gap-5">
        <SaFormHeader
          back={<SaBack href={`/clubs/${clubId}/dashboard`} />}
          title="Rotary Network"
          lead={<>{clubName ? `${clubName}: ` : ""}terminated and potential members, kept so the club can stay in touch.</>}
        />

        {loading ? (
          <ListPageSkeleton />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {subModules.map((mod) => (
              <button
                key={mod.key}
                type="button"
                disabled={navigatingKey === mod.key}
                onClick={() => {
                  setNavigatingKey(mod.key);
                  router.push(`/clubs/${clubId}/rotary-network/${mod.key}`);
                }}
                className="rounded-2lg text-start outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring disabled:opacity-70"
              >
                <AgCard className="h-full hover:border-border-button-hover">
                  <div className="flex items-start gap-4">
                    {navigatingKey === mod.key ? <RotaryLoader size="sm" /> : <mod.icon className="mt-0.5 size-6 shrink-0 text-foreground-icon-secondary" aria-hidden />}
                    <div className="min-w-0">
                      <div className="text-headline-semibold text-text-primary">{mod.name}</div>
                      <p className="m-0 mt-1 text-body-regular text-text-secondary">{mod.description}</p>
                    </div>
                  </div>
                </AgCard>
              </button>
            ))}
          </div>
        )}
      </div>
    </ProtectedRoute>
  );
}
