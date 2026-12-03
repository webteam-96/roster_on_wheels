"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import ProtectedRoute from "@/components/ProtectedRoute";
import { Button, ButtonLink } from "@/components/base/buttons/button";
import { Chip } from "@/components/base/badges/chip";
import { RiAddLine, RiMailSendLine } from "@remixicon/react";
import { AgCard, AgSectionHead } from "@/components/ag/AgUi";
import { AgHero, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { SaBack, SaEmpty } from "@/components/sa/SaModuleKit";
import { ListPageSkeleton } from "@/components/row/AppKit";
import { getBulletins, type BulletinListItem } from "@/services/api";
import { appLocale } from "@/lib/appFormat";

// Club email bulletins: drafts to finish and the archive of sent issues (gap #6).
export default function BulletinsPage() {
  const clubId = Number(useParams().id);
  const [items, setItems] = useState<BulletinListItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    setItems(null);
    try {
      setItems(await getBulletins(clubId));
    } catch (err: any) {
      setError(err?.response?.data?.message || "The bulletins could not be loaded.");
    }
  }, [clubId]);

  useEffect(() => { load(); }, [load]);

  const drafts = items?.filter((b) => b.status !== "Sent") ?? [];
  const sent = items?.filter((b) => b.status === "Sent") ?? [];
  const when = (d: string) => new Date(d).toLocaleDateString(appLocale(), { day: "numeric", month: "short", year: "numeric" });
  const last = sent.find((b) => b.sentDate);

  const row = (b: BulletinListItem) => (
    <li key={b.id} className="border-t border-separator-border first:border-t-0">
      <Link
        href={`/clubs/${clubId}/bulletins/${b.id}`}
        className="flex flex-wrap items-center justify-between gap-3 rounded-lg px-2 py-3 outline-none hover:bg-background-secondary-default focus-visible:ring-2 focus-visible:ring-border-focus-ring"
      >
        <span className="min-w-0">
          <span className="block text-body-semibold text-text-primary">{b.title}</span>
          <span className="text-caption-1-medium text-text-secondary">
            {b.status === "Sent" && b.sentDate
              ? `Sent ${when(b.sentDate)}${b.totalRecipients ? `, ${b.totalRecipients} members` : ""}${b.subscriberCount ? `, ${b.subscriberCount} subscribers` : ""}`
              : `Started ${when(b.createdDate)}`}
          </span>
        </span>
        <Chip variant="subtle" color={b.status === "Sent" ? "lime" : "neutral"}>{b.status}</Chip>
      </Link>
    </li>
  );

  return (
    <ProtectedRoute>
      <div className="flex flex-col gap-5">
        <SaBack href={`/clubs/${clubId}/mass-emails`} label="Back to mass emails" />
        <AgHero
          chips={<><HeroChip>Club bulletins</HeroChip><HeroChip>Email</HeroChip></>}
          title="Club bulletins"
          lead="Build the weekly bulletin from club news, upcoming events and birthdays, then send it to members by email."
          action={<ButtonLink variant="secondary" leadingIcon={RiAddLine} href={`/clubs/${clubId}/bulletins/new`}>New bulletin</ButtonLink>}
        >
          <HeroTile label="Drafts" value={items ? drafts.length : "-"} sub="Not sent yet" />
          <HeroTile label="Sent" value={items ? sent.length : "-"} sub="In the archive" />
          <HeroTile label="Last sent" value={last?.sentDate ? when(last.sentDate) : "-"} sub={last?.totalRecipients ? `${last.totalRecipients} members` : undefined} />
        </AgHero>

        <div className="flex flex-wrap gap-2">
          <ButtonLink variant="secondary" href={`/clubs/${clubId}/stories`}>Stories to review</ButtonLink>
          <ButtonLink variant="secondary" href={`/clubs/${clubId}/bulletins/subscribers`}>Subscribers</ButtonLink>
        </div>

        {error ? (
          <SaEmpty title="Bulletins did not load" body={error} action={<Button variant="secondary" onClick={load}>Try again</Button>} />
        ) : items === null ? (
          <ListPageSkeleton />
        ) : items.length === 0 ? (
          <SaEmpty
            icon={RiMailSendLine}
            title="No bulletins yet"
            body="Start one with New bulletin. Sent bulletins stay here as the club archive, and members read them in the app."
            action={<ButtonLink leadingIcon={RiAddLine} href={`/clubs/${clubId}/bulletins/new`}>New bulletin</ButtonLink>}
          />
        ) : (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            <AgCard className="lg:col-span-5">
              <AgSectionHead title="Drafts" hint="Finish and send these." />
              {drafts.length === 0
                ? <p className="m-0 text-body-regular text-text-secondary">No drafts open.</p>
                : <ul className="m-0 list-none p-0">{drafts.map(row)}</ul>}
            </AgCard>
            <AgCard className="lg:col-span-7">
              <AgSectionHead title="Archive" hint="Members read these in the app." />
              {sent.length === 0
                ? <p className="m-0 text-body-regular text-text-secondary">Nothing sent yet.</p>
                : <ul className="m-0 list-none p-0">{sent.map(row)}</ul>}
            </AgCard>
          </div>
        )}
      </div>
    </ProtectedRoute>
  );
}
