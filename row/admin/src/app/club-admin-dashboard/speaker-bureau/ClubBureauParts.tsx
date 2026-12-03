"use client";

/**
 * Club admin view of the speaker bureau parts (form, speaker list, profile) in the AG design. Same fields, values and
 * callbacks as components/speakerBureau/BureauParts.tsx, which the district admin keeps; only the UI differs.
 */

import type { ReactNode } from "react";
import { RiAddLine, RiCloseLine, RiStarFill } from "@remixicon/react";
import { Button } from "@/components/base/buttons/button";
import { Checkbox } from "@/components/base/checkbox/checkbox";
import { Input } from "@/components/base/input/input";
import { Skeleton } from "@/components/base/skeleton/skeleton";
import { SpinnerGlyph } from "@/components/base/spinner/spinner";
import { AgCard, AgPill, AgSectionHead, AgTable, agTd, agTh } from "@/components/ag/AgUi";
import { FieldTextArea } from "../volunteers/boardFields";
import { PersonMark } from "../clubAvatar";
import { useFormat } from "@/hooks/useFormat";
import { modeText, ratingText, tagList } from "@/lib/speakerBureau";
import type { BureauEntry, BureauProfile, SaveBureauEntry } from "@/types/speakerBureau";

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000";

export function ClubEntryForm({ form, onChange, onSubmit, onCancel, busy, submitLabel }: {
  form: SaveBureauEntry; onChange: (f: SaveBureauEntry) => void; onSubmit: () => void; onCancel?: () => void; busy: boolean; submitLabel: string;
}) {
  const set = (patch: Partial<SaveBureauEntry>) => onChange({ ...form, ...patch });
  return (
    <form className="grid grid-cols-1 gap-4 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); onSubmit(); }}>
      <Input label="Name" isRequired maxLength={150} value={form.name} onChange={(v) => set({ name: v })} />
      <Input label="City or area" maxLength={150} value={form.city ?? ""} onChange={(v) => set({ city: v })} />
      <Input label="Topics" hint="Separate with commas" isRequired maxLength={800} placeholder="Polio, Water and sanitation" value={form.topics}
        onChange={(v) => set({ topics: v })} />
      <Input label="Languages" hint="Separate with commas" maxLength={300} placeholder="English, Sinhala" value={form.languages}
        onChange={(v) => set({ languages: v })} />
      <FieldTextArea className="sm:col-span-2" label="Bio" rows={3} maxLength={1500} value={form.bio ?? ""} onChange={(v) => set({ bio: v })} />
      <Input label="Email" hint="Shown to members of the district only" type="email" maxLength={254} value={form.email ?? ""} onChange={(v) => set({ email: v })} />
      <Input label="Phone" hint="Shown to members of the district only" type="tel" maxLength={40} value={form.phone ?? ""} onChange={(v) => set({ phone: v })} />
      <div className="flex flex-wrap gap-6 sm:col-span-2">
        <Checkbox isSelected={form.availableInPerson} onChange={(v) => set({ availableInPerson: v })}>Talks in person</Checkbox>
        <Checkbox isSelected={form.availableOnline} onChange={(v) => set({ availableOnline: v })}>Talks online</Checkbox>
      </div>
      <div className="flex flex-wrap items-center justify-end gap-2 border-t border-separator-border pt-4 sm:col-span-2">
        {onCancel && <Button type="button" variant="secondary" onClick={onCancel}>Cancel</Button>}
        <Button type="submit" disabled={busy} leadingIcon={busy ? undefined : RiAddLine}>
          {busy && <SpinnerGlyph size="xs" className="me-1.5 text-current" />}{submitLabel}
        </Button>
      </div>
    </form>
  );
}

export function ClubEntryTable({ list, empty, actions }: { list: BureauEntry[] | null; empty: ReactNode; actions: (e: BureauEntry) => ReactNode }) {
  if (!list) return <div aria-busy="true" className="flex flex-col gap-2">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-14 w-full rounded-lg" />)}</div>;
  if (list.length === 0) return <div className="rounded-lg bg-background-secondary-default p-6">{empty}</div>;
  return (
    <AgTable label="Speakers in the bureau">
      <thead>
        <tr>
          <th className={agTh}>Speaker</th>
          <th className={agTh}>Topics</th>
          <th className={agTh}>Languages and area</th>
          <th className={`${agTh} text-end`}>Rating</th>
          <th className={agTh}><span className="sr-only">Actions</span></th>
        </tr>
      </thead>
      <tbody>
        {list.map((e) => (
          <tr key={e.id}>
            <td className={agTd}>
              <div className="flex min-w-[200px] items-center gap-3">
                <PersonMark name={e.name} src={e.photoPath ? `${API}${e.photoPath}` : null} />
                <div className="min-w-0">
                  <p className="m-0 text-body-semibold">{e.name}</p>
                  <p className="m-0 text-caption-1-medium text-text-secondary">{modeText(e)}{e.proposedByClubName ? ` · Proposed by ${e.proposedByClubName}` : ""}</p>
                </div>
              </div>
            </td>
            <td className={agTd}>
              <div className="flex min-w-[160px] flex-wrap gap-1">{tagList(e.topics).slice(0, 4).map((t) => <AgPill key={t} tone="info">{t}</AgPill>)}</div>
            </td>
            <td className={`${agTd} text-text-secondary`}>{[tagList(e.languages).join(", "), e.city].filter(Boolean).join(" · ")}</td>
            <td className={`${agTd} whitespace-nowrap text-end tabular-nums`}>
              {e.averageRating != null && <RiStarFill aria-hidden className="me-1 inline size-4 align-[-2px] text-marigold" />}
              {ratingText(e)}
              <p className="m-0 text-caption-1-medium text-text-secondary">{e.talkCount} {e.talkCount === 1 ? "talk" : "talks"} booked</p>
            </td>
            <td className={`${agTd} whitespace-nowrap text-end`}>{actions(e)}</td>
          </tr>
        ))}
      </tbody>
    </AgTable>
  );
}

export function ClubProfilePanel({ profile, onClose }: { profile: BureauProfile | null; onClose: () => void }) {
  const fmt = useFormat();
  if (!profile) return <div aria-busy="true"><Skeleton className="h-40 w-full rounded-2lg" /></div>;
  const e = profile.entry;
  return (
    <AgCard ariaLabel={`Profile of ${e.name}`}>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <PersonMark name={e.name} src={e.photoPath ? `${API}${e.photoPath}` : null} className="size-12" />
          <div className="min-w-0">
            <h3 className="m-0 text-headline-semibold text-text-primary">{e.name}</h3>
            <p className="m-0 text-body-regular text-text-secondary">{ratingText(e)}. {modeText(e)}.</p>
          </div>
        </div>
        <Button variant="secondary" size="small" leadingIcon={RiCloseLine} onClick={onClose}>Close</Button>
      </div>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="flex flex-col gap-4">
          {e.bio && <p className="m-0 whitespace-pre-line text-body-regular text-text-primary">{e.bio}</p>}
          <dl className="m-0 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {[
              ["Topics", tagList(e.topics).join(", ")],
              ["Languages", tagList(e.languages).join(", ") || "Not given"],
              ["City or area", e.city || "Not given"],
              ["Contact", [e.email, e.phone].filter(Boolean).join(", ") || "Not given"],
            ].map(([k, v]) => (
              <div key={k} className="min-w-0"><dt className="text-caption-1-medium text-text-secondary">{k}</dt><dd className="m-0 wrap-break-word text-body-medium">{v}</dd></div>
            ))}
          </dl>
        </div>
        <div>
          <AgSectionHead title="Ratings from clubs" />
          {profile.ratings.length === 0 ? (
            <p className="m-0 text-body-regular text-text-secondary">No club has rated this speaker yet.</p>
          ) : (
            <ul className="m-0 flex list-none flex-col p-0">
              {profile.ratings.map((r) => (
                <li key={r.id} className="border-t border-separator-border py-3 first:border-t-0 first:pt-0">
                  <p className="m-0 text-body-semibold">{r.rating} of 5 <span className="text-body-regular text-text-secondary">· {r.clubName ?? "A club"}, {fmt.date(r.talkDate.slice(0, 10))}</span></p>
                  {r.comment && <p className={r.commentHidden ? "m-0 text-text-secondary line-through" : "m-0"}>{r.comment}</p>}
                  {r.commentHidden && <p className="m-0 text-caption-1-medium text-text-secondary">Comment hidden from members</p>}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </AgCard>
  );
}

