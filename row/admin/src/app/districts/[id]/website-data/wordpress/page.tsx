"use client";

import { useParams } from "next/navigation";
import ProtectedRoute from "@/components/ProtectedRoute";
import { AgPage } from "@/components/ag/AgUi";
import { PageHead } from "@/app/districts/agAdminParts";
import WordPressConnectorPanel from "@/components/website/WordPressConnectorPanel";

export default function DistrictWordPressConnectorPage() {
  const params = useParams();
  const districtId = Number(params.id);

  return (
    <ProtectedRoute>
      <AgPage>
        <PageHead
          back={`/districts/${districtId}/website-data`}
          title="WordPress connector"
          lead="Show the district's events, team, news, projects, club directory and public documents on a WordPress site with the ROW Connector plugin."
        />
        <WordPressConnectorPanel scope="districts" scopeId={districtId} />
      </AgPage>
    </ProtectedRoute>
  );
}
