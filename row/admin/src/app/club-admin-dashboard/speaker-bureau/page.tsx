"use client";

/**
 * Club Admin Dashboard › Speaker bureau (flagged module "volunteers"). Find a speaker in the district's bureau by
 * topic, language, online / in person and rating; book them for a meeting (they go on the club's speakers list too);
 * rate the talk once it took place; propose a new speaker to the district.
 */

import { confirmDialog } from "@/lib/confirm";
import { useCallback, useEffect, useState } from "react";
import { RiAddLine, RiDeleteBinLine, RiStarLine } from "@remixicon/react";
import { Button } from "@/components/base/buttons/button";
import { Skeleton } from "@/components/base/skeleton/skeleton";
import { SpinnerGlyph } from "@/components/base/spinner/spinner";
import { AgCard, AgPill, AgSectionHead } from "@/components/ag/AgUi";
import { AgHero, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { SearchField } from "@/components/base/search-field/search-field";
import ErrorAlert from "@/components/ErrorAlert";
import { ClubEntryForm, ClubEntryTable, ClubProfilePanel } from "./ClubBureauParts";
import { DateTile, PersonMark } from "../clubAvatar";
import { FieldInput, FieldSelect, FieldTextArea } from "../volunteers/boardFields";
import { useAuth } from "@/contexts/AuthContext";
import { useFormat, useToday } from "@/hooks/useFormat";
import {
  bookBureauSpeaker, cancelBureauBooking, findBureauSpeakers, getBureauBookings, getClubBureauProfile, proposeBureauSpeaker,
  rateBureauSpeaker,
} from "@/services/api";
import { blankBureauEntry, cleanBureauForm, tagList } from "@/lib/speakerBureau";
import type { BureauBooking, BureauEntry, BureauProfile, BureauSearch, SaveBureauEntry } from "@/types/speakerBureau";

const message = (err: any, fallback: string) => err?.response?.data?.message || fallback;

export default function ClubSpeakerBureauPage() {
  const { selectedClubId: clubId } = useAuth();
  const today = useToday();
  const [search, setSearch] = useState<BureauSearch>({});
  const [list, setList] = useState<BureauEntry[] | null>(null);
  const [bookings, setBookings] = useState<BureauBooking[] | null>(null);
  const [profileId, setProfileId] = useState<number | null>(null);
  const [profile, setProfile] = useState<BureauProfile | null>(null);
  const [booking, setBooking] = useState<{ entry: BureauEntry; date: string } | null>(null);
  const [proposing, setProposing] = useState(false);
  const [form, setForm] = useState<SaveBureauEntry>(blankBureauEntry);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    if (!clubId) return;
    setList(null);
    findBureauSpeakers(clubId, search)
      .then(setList)
      .catch((err) => { setList([]); setError(message(err, "Could not load the speaker bureau.")); });
  }, [clubId, search]);
  useEffect(() => {
    const t = setTimeout(load, 300);
    return () => clearTimeout(t);
  }, [load]);

  const loadBookings = useCallback(() => {
    if (!clubId) return;
    getBureauBookings(clubId)
      .then(setBookings)
      .catch((err) => { setBookings([]); setError(message(err, "Could not load your club's bookings.")); });
  }, [clubId]);
  useEffect(() => { setBookings(null); loadBookings(); }, [loadBookings]);

  if (!clubId) return <p className="m-0 text-body-regular text-text-secondary">Choose a club first.</p>;

  const open = (id: number) => {
    setProfileId(id);
    setProfile(null);
    getClubBureauProfile(clubId, id)
      .then(setProfile)
      .catch((err) => { setProfileId(null); setError(message(err, "Could not load the speaker.")); });
  };

  const book = async () => {
    if (!booking?.date) return;
    setBusy(true);
    try {
      await bookBureauSpeaker(clubId, booking.entry.id, booking.date);
      setNotice(`${booking.entry.name} is booked and added to your club's speakers.`);
      setBooking(null);
      loadBookings();
      load();
    } catch (err) {
      setError(message(err, "Could not book the speaker."));
    } finally {
      setBusy(false);
    }
  };

  const propose = async () => {
    setBusy(true);
    try {
      await proposeBureauSpeaker(clubId, cleanBureauForm(form));
      setForm(blankBureauEntry());
      setProposing(false);
      setNotice("Speaker proposed. The district lists them once it approves.");
    } catch (err) {
      setError(message(err, "Could not propose the speaker."));
    } finally {
      setBusy(false);
    }
  };

  const coming = (bookings ?? []).filter((b) => b.talkDate.slice(0, 10) >= today).length;
  const toRate = (bookings ?? []).filter((b) => b.canRate && b.rating == null).length;

  return (
    <div className="flex flex-col gap-6">
      <AgHero
        chips={<><HeroChip dot="#4ADE80">District bureau</HeroChip><HeroChip>Rated by clubs</HeroChip></>}
        title="Speaker bureau"
        lead="Speakers your district recommends. Book one for a meeting, then rate the talk so other clubs can choose well."
        action={!proposing && <Button variant="secondary" leadingIcon={RiAddLine} onClick={() => setProposing(true)}>Propose a speaker</Button>}
      >
        <HeroTile label="Speakers found" value={list ? list.length : "-"} sub="Matching your filters" />
        <HeroTile label="Your bookings" value={bookings ? bookings.length : "-"} sub="All time" />
        <HeroTile label="Coming talks" value={bookings ? coming : "-"} sub="Booked from today on" />
        <HeroTile label="To rate" value={bookings ? toRate : "-"} sub={toRate ? "Talks waiting for your rating" : "Nothing waiting"} />
      </AgHero>
      {notice && <p className="m-0 text-body-medium text-status-lime-text" role="status">{notice}</p>}

      {proposing && (
        <AgCard>
          <AgSectionHead title="Propose a speaker" hint="The district lists them once it approves. You can also share a speaker from your club's speakers list." />
          <ClubEntryForm form={form} onChange={setForm} onSubmit={propose} onCancel={() => setProposing(false)} busy={busy} submitLabel="Send to the district" />
        </AgCard>
      )}

      <AgCard>
        <AgSectionHead title="Find a speaker" hint="Filter by topic, language, how they talk and how clubs rated them" />
        <ClubBureauFilters value={search} onChange={setSearch} />
        <ClubEntryTable list={list}
          empty={<>
            <p className="m-0 text-body-semibold text-text-primary">No speakers match</p>
            <p className="m-0 mt-1 text-body-regular text-text-secondary">Try fewer filters, or propose a speaker you know to your district.</p>
          </>}
          actions={(e) => (
            <>
              <Button variant="ghost" size="small" onClick={() => open(e.id)}>Profile</Button>
              <Button variant="secondary" size="small" onClick={() => setBooking({ entry: e, date: "" })}>Book</Button>
            </>
          )} />
        {booking && (
          <div className="mt-4 flex flex-wrap items-end gap-3 rounded-lg bg-background-secondary-default p-4">
            <FieldInput className="w-full sm:w-64" label={`Meeting date for ${booking.entry.name}`} type="date" isRequired value={booking.date}
              onChange={(v) => setBooking({ ...booking, date: v })} />
            <Button variant="secondary" onClick={() => setBooking(null)}>Cancel</Button>
            <Button disabled={busy || !booking.date} onClick={book}>
              {busy && <SpinnerGlyph size="xs" className="me-1.5 text-current" />}Book speaker
            </Button>
          </div>
        )}
      </AgCard>
      {profileId && <ClubProfilePanel profile={profile} onClose={() => setProfileId(null)} />}

      <BookingsSection clubId={clubId} today={today} bookings={bookings} onChanged={() => { loadBookings(); load(); }} onError={setError} />

      <ErrorAlert open={!!error} title="Could not do that" description={error || ""} onOk={() => setError(null)} />
    </div>
  );
}

function BookingsSection({ clubId, today, bookings, onChanged, onError }: {
  clubId: number; today: string; bookings: BureauBooking[] | null; onChanged: () => void; onError: (m: string) => void;
}) {
  const fmt = useFormat();
  const [rating, setRating] = useState<{ booking: BureauBooking; score: string; comment: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const cancel = async (b: BureauBooking) => {
    if (!(await confirmDialog({ message: `Cancel the booking of ${b.name}? They come off your club's speakers list too.` }))) return;
    try {
      await cancelBureauBooking(clubId, b.id);
      onChanged();
    } catch (err) {
      onError(message(err, "Could not cancel the booking."));
    }
  };

  const rate = async () => {
    if (!rating?.score) return;
    setBusy(true);
    try {
      await rateBureauSpeaker(clubId, rating.booking.entryId, {
        talkDate: rating.booking.talkDate.slice(0, 10), rating: Number(rating.score), comment: rating.comment.trim() || null,
      });
      setRating(null);
      onChanged();
    } catch (err) {
      onError(message(err, "Could not save the rating."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AgCard>
      <AgSectionHead title="Your club's bookings" hint="Booked speakers also go on your club's speakers list" />
      {!bookings ? (
        <div aria-busy="true"><Skeleton className="h-40 w-full rounded-lg" /></div>
      ) : bookings.length === 0 ? (
        <div className="rounded-lg bg-background-secondary-default p-6">
          <p className="m-0 text-body-semibold text-text-primary">No speakers booked yet</p>
          <p className="m-0 mt-1 text-body-regular text-text-secondary">Find a speaker above and book them for a meeting. After the talk you can rate it here.</p>
        </div>
      ) : (
        <ul className="m-0 flex list-none flex-col p-0">
          {bookings.map((b) => {
            const day = b.talkDate.slice(0, 10);
            return (
              <li key={b.id} className="flex flex-wrap items-center gap-3 border-t border-separator-border py-3 first:border-t-0 first:pt-0 sm:flex-nowrap">
                <DateTile iso={day} muted={day < today} />
                <PersonMark name={b.name} />
                <div className="min-w-0 flex-1">
                  <p className="m-0 truncate text-body-semibold text-text-primary">{b.name}</p>
                  <p className="m-0 truncate text-body-regular text-text-secondary">{tagList(b.topics).join(", ")}</p>
                  {b.rating != null && b.comment && <p className="m-0 text-caption-1-medium text-text-secondary">&ldquo;{b.comment}&rdquo;</p>}
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  {b.rating != null ? <AgPill tone="good">Rated {b.rating} of 5</AgPill>
                    : day >= today ? <AgPill tone="info">Coming</AgPill>
                    : b.canRate ? <AgPill tone="warn">Not rated yet</AgPill> : <AgPill>After the talk</AgPill>}
                  {b.canRate && (
                    <Button variant="secondary" size="small" leadingIcon={RiStarLine} onClick={() => setRating({ booking: b, score: "", comment: "" })}>Rate</Button>
                  )}
                  {b.rating == null && (
                    <Button variant="ghost" size="small" iconOnly leadingIcon={RiDeleteBinLine} aria-label={`Cancel the booking of ${b.name}`} onClick={() => cancel(b)} />
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {rating && (
        <div className="mt-4 grid grid-cols-1 gap-4 rounded-lg bg-background-secondary-default p-4 md:grid-cols-[200px_1fr]">
          <p className="m-0 text-body-semibold text-text-primary md:col-span-2">
            Rate {rating.booking.name}, {fmt.date(rating.booking.talkDate.slice(0, 10))}
          </p>
          <FieldSelect label="Rating" value={rating.score} onChange={(v) => setRating({ ...rating, score: v })} options={[
            { value: "", label: "Choose" },
            { value: "5", label: "5, excellent" },
            { value: "4", label: "4, good" },
            { value: "3", label: "3, fair" },
            { value: "2", label: "2, weak" },
            { value: "1", label: "1, poor" },
          ]} />
          <FieldTextArea label="Comment for other clubs (optional)" rows={2} maxLength={500} value={rating.comment}
            onChange={(v) => setRating({ ...rating, comment: v })} />
          <div className="flex justify-end gap-2 md:col-span-2">
            <Button variant="secondary" onClick={() => setRating(null)}>Cancel</Button>
            <Button disabled={busy || !rating.score} onClick={rate}>
              {busy && <SpinnerGlyph size="xs" className="me-1.5 text-current" />}Save rating
            </Button>
          </div>
        </div>
      )}
    </AgCard>
  );
}

/** The bureau search as one aligned toolbar (club view of BureauParts' SearchFilters; same fields and values). */
function ClubBureauFilters({ value, onChange }: { value: BureauSearch; onChange: (s: BureauSearch) => void }) {
  const set = (patch: Partial<BureauSearch>) => onChange({ ...value, ...patch });
  return (
    <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <SearchField aria-label="Topic" placeholder="Topic" value={value.topic ?? ""} onChange={(v) => set({ topic: v })} />
      <SearchField aria-label="Language" placeholder="Language" value={value.language ?? ""} onChange={(v) => set({ language: v })} />
      <FieldSelect aria-label="How" value={value.mode ?? ""} onChange={(v) => set({ mode: v as BureauSearch["mode"] })} options={[
        { value: "", label: "Online or in person" }, { value: "online", label: "Online" }, { value: "in_person", label: "In person" },
      ]} />
      <FieldSelect aria-label="Rating" value={value.minRating == null ? "" : String(value.minRating)}
        onChange={(v) => set({ minRating: v ? Number(v) : undefined })} options={[
          { value: "", label: "Any rating" }, { value: "3", label: "3 or more" }, { value: "4", label: "4 or more" }, { value: "4.5", label: "4.5 or more" },
        ]} />
    </div>
  );
}
