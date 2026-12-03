"use client";

import { useState, useEffect } from "react";
import { useParams } from "next/navigation";
import { DocumentDetail } from "@/types/document";
import { getClub, getDocument } from "@/services/api";
import { useAuth } from "@/contexts/AuthContext";
import ErrorAlert from "@/components/ErrorAlert";
import ProtectedRoute from "@/components/ProtectedRoute";
import { ButtonLink } from "@/components/base/buttons/button";
import { Chip } from "@/components/base/badges/chip";
import { Pencil } from "@/components/icons";
import { appLocale } from "@/lib/appFormat";
import { RecordHero, HeroChip, HeroTile, RecordSplit, RecordCard, Facts, FileLink, RecordLoading, RecordNotFound, API_BASE, fmtDate, fmtDateTime } from "../../recordParts";

export default function DocumentViewPage() {
  const params = useParams();
  const clubId = Number(params.id);
  const documentId = Number(params.documentId);
  const { isSuperAdmin, isAdmin } = useAuth();

  const [clubName, setClubName] = useState("");
  const [document, setDocument] = useState<DocumentDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const canManage = isSuperAdmin || isAdmin;

  useEffect(() => {
    async function init() {
      try {
        const [club, doc] = await Promise.all([
          getClub(clubId),
          getDocument(clubId, documentId),
        ]);
        setClubName(club.clubName);
        setDocument(doc);
      } catch (err: any) {
        setErrorMessage(err?.response?.data?.message || err?.response?.data || "Failed to load document details.");
      } finally {
        setLoading(false);
      }
    }
    init();
  }, [clubId, documentId]);

  const back = `/clubs/${clubId}/documents`;
  if (loading) return <ProtectedRoute><RecordLoading /></ProtectedRoute>;
  if (!document) {
    return (
      <ProtectedRoute>
        <RecordNotFound what="Document" back={back} backLabel="Back to documents" />
        <ErrorAlert open={!!errorMessage} title="Error" description={errorMessage || ""} onOk={() => setErrorMessage(null)} />
      </ProtectedRoute>
    );
  }
  const loc = appLocale();
  const toneOf = (s: string) => (s === "Published" ? "lime" : s === "Expired" ? "rose" : "yellow");
  const fileUrl = `${API_BASE}${document.filePath}`;
  const displayFileName = document.originalFileName || document.filePath.split("/").pop() || "File";
  const viewOnly = document.accessType === "view_only";
  const ext = (displayFileName.split(".").pop() || "").toUpperCase();
  const live = Math.max(0, Math.round((new Date(document.expiryDateTime).getTime() - new Date(document.publishDateTime).getTime()) / 86400000));

  return (
    <ProtectedRoute>
      <div className="flex flex-col gap-5 pb-10">
        <RecordHero
          back={back}
          chips={<><HeroChip>Document</HeroChip><Chip variant="bold" color={toneOf(document.status)}>{document.status}</Chip></>}
          title={document.title}
          lead={clubName}
          action={canManage && <ButtonLink href={`/clubs/${clubId}/documents/${documentId}/edit`} variant="secondary" leadingIcon={Pencil}>Edit</ButtonLink>}
        >
          <HeroTile label="Access" value={viewOnly ? "View only" : "Downloadable"} />
          <HeroTile label="Publishes" value={fmtDate(document.publishDateTime, loc)} />
          <HeroTile label="Expires" value={fmtDate(document.expiryDateTime, loc)} />
          <HeroTile label="Live for" value={`${live} ${live === 1 ? "day" : "days"}`} />
        </RecordHero>

        <RecordSplit
          main={
            <RecordCard title="File" hint={viewOnly ? "Members can open it in the browser only." : "Members can download it."}>
              <FileLink href={fileUrl} label={displayFileName} sub={ext ? `${ext} file, ${viewOnly ? "opens in a new tab" : "download"}` : undefined} download={!viewOnly} />
            </RecordCard>
          }
          side={
            <RecordCard title="Details">
              <Facts items={[
                ["Status", <Chip key="s" variant="subtle" color={toneOf(document.status)}>{document.status}</Chip>],
                ["Access type", viewOnly ? "View only" : "Downloadable"],
                ["Publish date and time", fmtDateTime(document.publishDateTime, loc)],
                ["Expiry date and time", fmtDateTime(document.expiryDateTime, loc)],
              ]} />
            </RecordCard>
          }
        />

        <ErrorAlert open={!!errorMessage} title="Error" description={errorMessage || ""} onOk={() => setErrorMessage(null)} />
      </div>
    </ProtectedRoute>
  );
}
