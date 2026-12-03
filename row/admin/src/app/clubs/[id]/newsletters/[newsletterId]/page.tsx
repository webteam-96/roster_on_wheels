"use client";

import { useState, useEffect } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { NewsletterDetail } from "@/types/newsletter";
import { getClub, getNewsletter } from "@/services/api";
import { useAuth } from "@/contexts/AuthContext";
import ErrorAlert from "@/components/ErrorAlert";
import ProtectedRoute from "@/components/ProtectedRoute";
import { ButtonLink } from "@/components/base/buttons/button";
import { Chip } from "@/components/base/badges/chip";
import { Pencil } from "@/components/icons";
import { appLocale } from "@/lib/appFormat";
import { RecordHero, HeroChip, HeroTile, RecordSplit, RecordCard, Facts, FileLink, YesNo, RecordLoading, RecordNotFound, API_BASE, fmtDate, fmtDateTime } from "../../recordParts";

export default function NewsletterViewPage() {
  const params = useParams();
  const searchParams = useSearchParams();
  const clubId = Number(params.id);
  const newsletterId = Number(params.newsletterId);
  const from = searchParams.get("from");
  const fromParam = from ? `?from=${from}` : "";
  const listUrl = `/clubs/${clubId}/newsletters${fromParam}`;
  const { isSuperAdmin, isAdmin } = useAuth();

  const [clubName, setClubName] = useState("");
  const [newsletter, setNewsletter] = useState<NewsletterDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const canManage = isSuperAdmin || isAdmin;

  useEffect(() => {
    async function init() {
      try {
        const [club, nl] = await Promise.all([
          getClub(clubId),
          getNewsletter(clubId, newsletterId),
        ]);
        setClubName(club.clubName);
        setNewsletter(nl);
      } catch (err: any) {
        setErrorMessage(err?.response?.data?.message || err?.response?.data || "Failed to load newsletter details.");
      } finally {
        setLoading(false);
      }
    }
    init();
  }, [clubId, newsletterId]);

  const back = listUrl;
  if (loading) return <ProtectedRoute><RecordLoading /></ProtectedRoute>;
  if (!newsletter) {
    return (
      <ProtectedRoute>
        <RecordNotFound what="Newsletter" back={back} backLabel="Back to newsletters" />
        <ErrorAlert open={!!errorMessage} title="Error" description={errorMessage || ""} onOk={() => setErrorMessage(null)} />
      </ProtectedRoute>
    );
  }
  const loc = appLocale();
  const toneOf = (s: string) => (s === "Published" ? "lime" : s === "Expired" ? "rose" : "yellow");
  const isLink = newsletter.attachmentType === "link";
  const live = Math.max(0, Math.round((new Date(newsletter.expiryDateTime).getTime() - new Date(newsletter.publishDateTime).getTime()) / 86400000));

  return (
    <ProtectedRoute>
      <div className="flex flex-col gap-5 pb-10">
        <RecordHero
          back={back}
          chips={<><HeroChip>Newsletter</HeroChip><Chip variant="bold" color={toneOf(newsletter.status)}>{newsletter.status}</Chip></>}
          title={newsletter.title}
          lead={clubName}
          action={canManage && <ButtonLink href={`/clubs/${clubId}/newsletters/${newsletterId}/edit${fromParam}`} variant="secondary" leadingIcon={Pencil}>Edit</ButtonLink>}
        >
          <HeroTile label="Format" value={isLink ? "Link" : "PDF file"} />
          <HeroTile label="Publishes" value={fmtDate(newsletter.publishDateTime, loc)} />
          <HeroTile label="Expires" value={fmtDate(newsletter.expiryDateTime, loc)} />
          <HeroTile label="Live for" value={`${live} ${live === 1 ? "day" : "days"}`} />
        </RecordHero>

        <RecordSplit
          main={
            <RecordCard title={isLink ? "Link" : "File"}>
              {isLink && newsletter.linkUrl ? <FileLink href={newsletter.linkUrl} label={newsletter.linkUrl} sub="Opens in a new tab" />
                : !isLink && newsletter.filePath ? <FileLink href={`${API_BASE}${newsletter.filePath}`} label="View or download PDF" sub={newsletter.filePath.split("/").pop()} />
                : <p className="m-0 text-body-regular text-text-tertiary">No attachment was added.</p>}
            </RecordCard>
          }
          side={
            <RecordCard title="Details">
              <Facts items={[
                ["Status", <Chip key="s" variant="subtle" color={toneOf(newsletter.status)}>{newsletter.status}</Chip>],
                ["Type", isLink ? "Link" : "File (PDF)"],
                ["Publish date and time", fmtDateTime(newsletter.publishDateTime, loc)],
                ["Expiry date and time", fmtDateTime(newsletter.expiryDateTime, loc)],
                ["Email to members", <YesNo key="e" on={newsletter.isSendEmail} />],
              ]} />
            </RecordCard>
          }
        />

        <ErrorAlert open={!!errorMessage} title="Error" description={errorMessage || ""} onOk={() => setErrorMessage(null)} />
      </div>
    </ProtectedRoute>
  );
}
