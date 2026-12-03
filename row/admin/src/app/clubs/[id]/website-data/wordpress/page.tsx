"use client";

import { useParams } from "next/navigation";
import ProtectedRoute from "@/components/ProtectedRoute";
import { AgPage } from "@/components/ag/AgUi";
import { PageHead } from "@/app/districts/agAdminParts";
import WordPressConnectorPanel from "@/components/website/WordPressConnectorPanel";

export default function ClubWordPressConnectorPage() {
  const params = useParams();
  const clubId = Number(params.id);

  return (
    <ProtectedRoute>
      <AgPage>
        <PageHead
          back={`/clubs/${clubId}/website-data`}
          title="WordPress connector"
          lead="Show this club's events, officers, news, projects, directory and public documents on a WordPress site with the ROW Connector plugin."
        />
        <WordPressConnectorPanel scope="clubs" scopeId={clubId} />
      </AgPage>
    </ProtectedRoute>
  );
}
