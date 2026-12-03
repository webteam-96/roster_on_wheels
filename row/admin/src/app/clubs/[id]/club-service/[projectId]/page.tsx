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

export default function ClubServiceViewPage() {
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
        setErrorMessage(err?.response?.data?.message || err?.response?.data || "Failed to load meeting details.");
      } finally {
        setLoading(false);
      }
    }
    init();
  }, [clubId, projectId]);

  const back = `/clubs/${clubId}/club-service`;
  return (
    <ProtectedRoute>
      {loading ? <RecordLoading /> : !project ? (
        <RecordNotFound what="Meeting" back={back} backLabel="Back to club service" />
      ) : (
        <ProjectRecordView
          project={project}
          clubName={clubName}
          avenue={"Club Service"}
          back={back}
          editHref={canManage ? `/clubs/${clubId}/club-service/${projectId}/edit?yearId=${yearId}` : null}
          focusLabel="Area of focus"
        />
      )}
      <ErrorAlert open={!!errorMessage} title="Error" description={errorMessage || ""} onOk={() => setErrorMessage(null)} />
    </ProtectedRoute>
  );
}
