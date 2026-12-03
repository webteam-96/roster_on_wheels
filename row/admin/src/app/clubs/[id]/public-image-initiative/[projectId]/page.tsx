"use client";

import { useState, useEffect } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { ProjectDetail } from "@/types/project";
import { getClub, getProject } from "@/services/api";
import { useAuth } from "@/contexts/AuthContext";
import ErrorAlert from "@/components/ErrorAlert";
import ProtectedRoute from "@/components/ProtectedRoute";
import ProjectRecordView from "../../ProjectRecordView";
import { RecordLoading, RecordNotFound } from "../../recordParts";

export default function PublicImageInitiativeViewPage() {
  const params = useParams();
  const searchParams = useSearchParams();
  const clubId = Number(params.id);
  const projectId = Number(params.projectId);
  const yearId = Number(searchParams.get("yearId") || searchParams.get("frozenYearId")) || 0;
  const { isSuperAdmin, isAdmin } = useAuth();

  const [clubName, setClubName] = useState("");
  const [project, setProject] = useState<ProjectDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const canManage = isSuperAdmin || isAdmin;

  useEffect(() => {
    async function init() {
      try {
        const [club, proj] = await Promise.all([getClub(clubId), getProject(clubId, yearId, projectId)]);
        setClubName(club.clubName);
        setProject(proj);
      } catch (err: any) {
        setErrorMessage(err?.response?.data?.message || err?.response?.data || "Failed to load project details.");
      } finally {
        setLoading(false);
      }
    }
    init();
  }, [clubId, projectId]);

  const back = `/clubs/${clubId}/public-image-initiative`;
  return (
    <ProtectedRoute>
      {loading ? <RecordLoading /> : !project ? (
        <RecordNotFound what="Project" back={back} backLabel="Back to public image initiative" />
      ) : (
        <ProjectRecordView
          project={project}
          clubName={clubName}
          avenue={"Public Image Initiative"}
          back={back}
          editHref={canManage ? `/clubs/${clubId}/public-image-initiative/${projectId}/edit?yearId=${yearId}` : null}
          focusLabel="Category"
          showType
        />
      )}
      <ErrorAlert open={!!errorMessage} title="Error" description={errorMessage || ""} onOk={() => setErrorMessage(null)} />
    </ProtectedRoute>
  );
}
