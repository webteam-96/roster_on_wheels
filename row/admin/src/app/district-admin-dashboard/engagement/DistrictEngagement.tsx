"use client";

/**
 * District admin Engagement in the AG design: fork of club-admin-dashboard/engagement/ClubEngagement.tsx plus the
 * district's milestone settings, with the same API calls and rules as the shared EngagementPanel (scope "districts").
 */

import { startTransition, useEffect, useState } from "react";
import { RiDownloadLine } from "@remixicon/react";
import AgTabSwap from "@/components/ag/AgTabSwap";
import { AgCard, AgPage, AgSectionHead, AgTable, agTd, agTh } from "@/components/ag/AgUi";
import { AgHero, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { Avatar } from "@/components/base/avatar/avatar";
import { Chip } from "@/components/base/badges/chip";
import { Button } from "@/components/base/buttons/button";
import { SegmentedControl, SegmentedControlItem } from "@/components/base/segmented-control/segmented-control";
import { Skeleton } from "@/components/base/skeleton/skeleton";
import { fmtDate } from "@/components/dashboard/formatters";
import { apiMessage } from "@/components/membership/FoundationDesignationsCard";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { CARD_STATUS_LABELS, parseMilestoneYears } from "@/lib/engagement";
import {
  decideSpotlightCard, getEngagementSettings, getSpotlightCardImage, getSpotlightCards, saveEngagementSettings, type SpotlightCard, type SpotlightStatus,
} from "@/services/api";
import { FieldInput, FieldTextArea } from "@/app/club-admin-dashboard/volunteers/boardFields";
import { cx } from "@/utils/cx";

const scope = "districts" as const;
const initials = (s: string) => s.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
const tone = { pending: "yellow", approved: "lime", rejected: "neutral" } as const;

export default function DistrictEngagement({ scopeId }: { scopeId: number }) {
  const [status, setStatus] = useState<SpotlightStatus | "">("pending");
  const [cards, setCards] = useState<SpotlightCard[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [preview, setPreview] = useState<SpotlightCard | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  // The district's saved milestone years, for the header tile (it used to show the defaults whatever was saved).
  const [milestoneYears, setMilestoneYears] = useState<number[] | null>(null);
  const previewId = preview?.id;

  useEffect(() => {
    if (!(scopeId > 0)) return;
    let live = true;
    setCards(null);
    setError(null);
    getSpotlightCards(scope, scopeId, status)
      .then((r) => live && setCards(r))
      .catch((err) => live && setError(apiMessage(err, "Could not load the spotlight cards.")));
    return () => { live = false; };
  }, [scopeId, status]);

  // The image needs the sign-in token, so it is fetched as a blob instead of an <img src> to the API.
  useEffect(() => {
    if (!previewId) return;
    let live = true;
    let url: string | null = null;
    setPreviewUrl(null);
    getSpotlightCardImage(previewId)
      .then((blob) => {
        if (!live) return;
        url = URL.createObjectURL(blob);
        setPreviewUrl(url);
      })
      .catch(() => live && setError("Could not load the card preview."));
    return () => {
      live = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [previewId]);

  const decide = async (card: SpotlightCard, decision: "approve" | "reject") => {
    setBusyId(card.id);
    setError(null);
    try {
      const { cardStatus } = await decideSpotlightCard(card.id, decision);
      setCards((cs) => cs && cs.map((c) => (c.id === card.id ? { ...c, cardStatus } : c)).filter((c) => !status || c.cardStatus === status));
      setPreview((p) => (p && p.id === card.id ? { ...p, cardStatus } : p));
    } catch (err) {
      setError(apiMessage(err, "Could not save the decision."));
    } finally {
      setBusyId(null);
    }
  };

  const download = async (card: SpotlightCard) => {
    setBusyId(card.id);
    setError(null);
    try {
      const url = URL.createObjectURL(await getSpotlightCardImage(card.id, true));
      const link = document.createElement("a");
      link.href = url;
      link.download = `spotlight-${card.id}.png`;
      link.click();
      URL.revokeObjectURL(url);
    } catch {
      setError("Could not download the card. Approve it first.");
    } finally {
      setBusyId(null);
    }
  };

  const actions = (card: SpotlightCard) => (
    <span className="inline-flex flex-wrap justify-end gap-2">
      {card.cardStatus !== "approved" && <Button size="small" disabled={busyId === card.id} onClick={() => decide(card, "approve")}>Approve</Button>}
      {card.cardStatus !== "rejected" && <Button size="small" variant="secondary" disabled={busyId === card.id} onClick={() => decide(card, "reject")}>Reject</Button>}
      {card.cardStatus === "approved" && (
        <Button size="small" variant="secondary" leadingIcon={RiDownloadLine} disabled={busyId === card.id} onClick={() => download(card)}>Download</Button>
      )}
    </span>
  );

  return (
    <AgPage>
      <AgHero
        chips={<><HeroChip dot="#4ADE80">Spotlight cards</HeroChip><HeroChip>Shared by hand, never auto-posted</HeroChip></>}
        title="Engagement"
        lead="Spotlight cards for membership milestones, new Paul Harris Fellows and club targets reached. Approve a card, then download it as an image to share."
      >
        <HeroTile label={status ? CARD_STATUS_LABELS[status] : "All cards"} value={cards ? cards.length : "-"} sub="Cards in this view" />
        <HeroTile label="Anniversary years" value={milestoneYears ? (milestoneYears.join(", ") || "None") : "-"} sub="Set below" />
        <HeroTile label="Paul Harris Fellows" value="90 days" sub="Designations awarded recently" />
        <HeroTile label="Checked" value="Hourly" sub="From 08:00 district time" />
      </AgHero>

      <MilestoneSettings districtId={scopeId} onYears={setMilestoneYears} />

      <AgCard padded={false} className="overflow-hidden">
        <div className="flex flex-wrap items-start justify-between gap-3 px-6 pt-5">
          <AgSectionHead title="Spotlight cards" hint="Each card waits for an admin before it can be downloaded." />
          <SegmentedControl aria-label="Show" selectedKeys={[status || "all"]}
            onSelectionChange={(keys) => { const k = [...keys][0]; if (k != null) startTransition(() => setStatus(k === "all" ? "" : (k as SpotlightStatus))); }}>
            <SegmentedControlItem id="pending">{CARD_STATUS_LABELS.pending}</SegmentedControlItem>
            <SegmentedControlItem id="approved">{CARD_STATUS_LABELS.approved}</SegmentedControlItem>
            <SegmentedControlItem id="rejected">{CARD_STATUS_LABELS.rejected}</SegmentedControlItem>
            <SegmentedControlItem id="all">All cards</SegmentedControlItem>
          </SegmentedControl>
        </div>
        {error && <p className="m-0 mx-6 mb-4 text-body-medium text-status-rose-text" role="alert">{error}</p>}
        <AgTabSwap id={status || "all"}>
          {cards === null ? (
            !error && <div className="flex flex-col gap-3 p-6 pt-0" aria-busy="true">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-10 w-full" />)}</div>
          ) : cards.length === 0 ? (
            <div className="m-6 mt-0 grid gap-6 rounded-lg border border-dashed border-separator-border p-8 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
              <div>
                <h3 className="m-0 text-headline-semibold text-text-primary">
                  {status ? `No cards in "${CARD_STATUS_LABELS[status]}"` : "No spotlight cards yet"}
                </h3>
                <p className="m-0 mt-2 text-body-regular text-text-secondary">
                  {status ? "Choose \"All cards\" to see the others. " : ""}Cards appear here on their own; there is nothing to enter. Earlier dates are not added.
                </p>
              </div>
              <ul className="m-0 flex list-none flex-col gap-3 p-0 text-body-regular text-text-secondary">
                <li><span className="text-body-medium text-text-primary">Membership anniversary.</span> 1, 3, 5 or 10 years (or the district&apos;s milestone years) from a member&apos;s joined date in the last 7 days.</li>
                <li><span className="text-body-medium text-text-primary">Paul Harris Fellow.</span> A designation awarded in the last 90 days.</li>
                <li><span className="text-body-medium text-text-primary">Club target reached.</span> Once per target, with a note to the District Governor.</li>
              </ul>
            </div>
          ) : (
            <AgTable label="Spotlight cards">
              <thead>
                <tr>
                  <th className={agTh}>Member or club</th><th className={agTh}>Club</th><th className={agTh}>Occasion</th><th className={agTh}>Date</th><th className={agTh}>Status</th>
                  <th className={cx(agTh, "text-end")}>Card</th>
                </tr>
              </thead>
              <tbody>
                {cards.map((c) => (
                  <tr key={c.id}>
                    <td className={agTd}>
                      <span className="flex items-center gap-3"><Avatar size="md" color="blue" initials={initials(c.memberName)} /><span>{c.memberName}</span></span>
                    </td>
                    <td className={cx(agTd, "text-text-secondary")}>{c.clubName}</td>
                    <td className={agTd}>{c.label}</td>
                    <td className={cx(agTd, "whitespace-nowrap text-text-secondary")}>{fmtDate(c.occurredOn)}</td>
                    <td className={agTd}><Chip variant="caption" color={tone[c.cardStatus]}>{CARD_STATUS_LABELS[c.cardStatus]}</Chip></td>
                    <td className={cx(agTd, "text-end")}>
                      <span className="inline-flex flex-wrap justify-end gap-2">
                        <Button size="small" variant="ghost" onClick={() => setPreview(c)}>Preview</Button>
                        {actions(c)}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </AgTable>
          )}
        </AgTabSwap>
      </AgCard>

      <Dialog open={!!preview} onOpenChange={(open) => !open && setPreview(null)}>
        <DialogContent className="max-w-3xl">
          {preview && (
            <>
              <DialogHeader>
                <DialogTitle>{preview.memberName}: {preview.label}</DialogTitle>
                <DialogDescription>{CARD_STATUS_LABELS[preview.cardStatus]}. {preview.text}</DialogDescription>
              </DialogHeader>
              {previewUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={previewUrl} alt={`Spotlight card for ${preview.memberName}`} className="w-full rounded-lg border border-separator-border" />
              ) : (
                <Skeleton className="aspect-1200/630 w-full" />
              )}
              {actions(preview)}
            </>
          )}
        </DialogContent>
      </Dialog>
    </AgPage>
  );
}

/** District milestone years and the Governor's message (same calls and validation as EngagementPanel's MilestoneSettings). */
function MilestoneSettings({ districtId, onYears }: { districtId: number; onYears: (years: number[]) => void }) {
  const [years, setYears] = useState("");
  const [message, setMessage] = useState("");
  const [governor, setGovernor] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const parsed = parseMilestoneYears(years);

  useEffect(() => {
    if (!(districtId > 0)) return;
    let live = true;
    getEngagementSettings(districtId)
      .then((s) => {
        if (!live) return;
        setYears(s.milestoneYears.join(", "));
        onYears(s.milestoneYears);
        setMessage(s.governorMessage ?? "");
        setGovernor(s.governorName ?? null);
        setLoaded(true);
      })
      .catch((err) => live && setError(apiMessage(err, "Could not load the milestone settings.")));
    return () => { live = false; };
  }, [districtId, onYears]);

  const save = async () => {
    if (!parsed) return;
    setBusy(true);
    setError(null);
    setSaved(false);
    try {
      const s = await saveEngagementSettings(districtId, { milestoneYears: parsed, governorMessage: message.trim() || null });
      setYears(s.milestoneYears.join(", "));
      onYears(s.milestoneYears);
      setSaved(true);
    } catch (err) {
      setError(apiMessage(err, "Could not save the milestone settings."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AgCard>
      <AgSectionHead title="Milestone messages" hint="Members get one email and one notice in the app on these anniversaries of their join date." />
      {!loaded && !error ? (
        <div className="grid gap-4 md:grid-cols-12" aria-busy="true">
          <Skeleton className="h-16 md:col-span-4" />
          <Skeleton className="h-28 md:col-span-8" />
        </div>
      ) : loaded && (
        <div className="grid gap-4 md:grid-cols-12">
          <div className="md:col-span-4">
            <FieldInput label="Years of membership to congratulate" value={years} placeholder="1, 3, 5, 10"
              onChange={(v) => { setYears(v); setSaved(false); }}
              hint={parsed === null ? "Enter whole numbers from 1 to 100, at most 10 of them." : "Leave it empty to send none."} />
          </div>
          <div className="md:col-span-8">
            <FieldTextArea label="Governor message (optional)" rows={4} maxLength={2000} value={message} onChange={(v) => { setMessage(v); setSaved(false); }} />
            <p className="m-0 mt-1 text-caption-1-regular text-text-tertiary">
              Sent instead of the standard text and signed by {governor ?? "the District Governor of the current Rotary year"}. You
              can use {"{name}"}, {"{years}"}, {"{club}"} and {"{foundation_link}"} (the district&apos;s Foundation giving link, set in Email Settings).
            </p>
          </div>
          <div className="flex items-center justify-end gap-3 md:col-span-12">
            {saved && <span className="text-body-medium text-text-secondary" role="status">Saved.</span>}
            <Button type="button" onClick={save} disabled={busy || parsed === null}>{busy ? "Saving" : "Save"}</Button>
          </div>
        </div>
      )}
      {error && <p className="m-0 mt-3 text-body-medium text-status-rose-text" role="alert">{error}</p>}
    </AgCard>
  );
}
