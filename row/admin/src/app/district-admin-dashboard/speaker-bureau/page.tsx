"use client";

/**
 * District Admin Dashboard › Speaker bureau (flagged module "volunteers"). The district's list of speakers that its
 * clubs can book: add and edit speakers, approve or reject the ones clubs propose, upload a photo, read the clubs'
 * ratings and hide an abusive comment (the score still counts).
 */

import { confirmDialog } from "@/lib/confirm";
import { useCallback, useEffect, useRef, useState } from "react";
import { RiAddLine, RiCheckLine, RiCloseLine, RiDeleteBinLine, RiPencilLine } from "@remixicon/react";
import { Button, ButtonLink } from "@/components/base/buttons/button";
import { AgBento, AgCard, AgPage, AgSectionHead } from "@/components/ag/AgUi";
import { AgDonut } from "@/components/ag/AgCharts";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import ErrorAlert from "@/components/ErrorAlert";
import { EntryForm, EntryTable, ProfilePanel, SearchFilters } from "@/components/speakerBureau/BureauParts";
import { useAuth } from "@/contexts/AuthContext";
import {
  deleteBureauEntry, getDistrictBureau, getDistrictBureauProfile, hideBureauComment, saveDistrictBureauEntry,
  setBureauEntryStatus, uploadBureauPhoto,
} from "@/services/api";
import { blankBureauEntry, cleanBureauForm, toBureauForm } from "@/lib/speakerBureau";
import type { BureauEntry, BureauProfile, BureauSearch, BureauStatus, SaveBureauEntry } from "@/types/speakerBureau";

const message = (err: any, fallback: string) => err?.response?.data?.message || fallback;

export default function DistrictSpeakerBureauPage() {
  const { selectedDistrictId: districtId } = useAuth();
  const [search, setSearch] = useState<BureauSearch>({ status: "" });
  const [list, setList] = useState<BureauEntry[] | null>(null);
  const [form, setForm] = useState<SaveBureauEntry>(blankBureauEntry);
  const [editing, setEditing] = useState<number | null>(null);
  const [photo, setPhoto] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [profileId, setProfileId] = useState<number | null>(null);
  const [profile, setProfile] = useState<BureauProfile | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  const load = useCallback(() => {
    if (!districtId) return;
    setList(null);
    getDistrictBureau(districtId, search)
      .then(setList)
      .catch((err) => { setList([]); setError(message(err, "Could not load the speaker bureau.")); });
  }, [districtId, search]);
  useEffect(() => {
    const t = setTimeout(load, 300);
    return () => clearTimeout(t);
  }, [load]);

  const loadProfile = useCallback((id: number) => {
    if (!districtId) return;
    setProfileId(id);
    setProfile(null);
    getDistrictBureauProfile(districtId, id)
      .then(setProfile)
      .catch((err) => { setProfileId(null); setError(message(err, "Could not load the speaker.")); });
  }, [districtId]);

  if (!districtId) return <p className="m-0 text-body-regular text-text-secondary">Choose a district first.</p>;

  const reset = () => {
    setEditing(null);
    setForm(blankBureauEntry());
    setPhoto(null);
    if (fileInput.current) fileInput.current.value = "";
  };

  const save = async () => {
    setBusy(true);
    setNotice(null);
    try {
      const saved = await saveDistrictBureauEntry(districtId, cleanBureauForm(form), editing ?? undefined);
      if (photo) await uploadBureauPhoto(districtId, saved.id, photo);
      reset();
      setNotice("Speaker saved.");
      load();
    } catch (err) {
      setError(message(err, "Could not save the speaker."));
    } finally {
      setBusy(false);
    }
  };

  const setStatus = async (e: BureauEntry, status: BureauStatus) => {
    try {
      await setBureauEntryStatus(districtId, e.id, status);
      load();
    } catch (err) {
      setError(message(err, "Could not change the status."));
    }
  };

  const remove = async (e: BureauEntry) => {
    if (!(await confirmDialog({ message: `Remove ${e.name} from the speaker bureau? Their ratings go too.`, destructive: true }))) return;
    try {
      await deleteBureauEntry(districtId, e.id);
      if (editing === e.id) reset();
      if (profileId === e.id) setProfileId(null);
      load();
    } catch (err) {
      setError(message(err, "Could not remove the speaker."));
    }
  };

  const hide = async (ratingId: number, hidden: boolean) => {
    try {
      await hideBureauComment(districtId, ratingId, hidden);
      if (profileId) loadProfile(profileId);
    } catch (err) {
      setError(message(err, "Could not change the comment."));
    }
  };

  const counts = { approved: 0, pending: 0, rejected: 0 } as Record<string, number>;
  for (const e of list ?? []) counts[e.status] = (counts[e.status] ?? 0) + 1;
  const mix = [
    { id: "approved", name: "Approved", value: counts.approved ?? 0, display: String(counts.approved ?? 0) },
    { id: "pending", name: "Waiting for approval", value: counts.pending ?? 0, display: String(counts.pending ?? 0) },
    { id: "rejected", name: "Rejected", value: counts.rejected ?? 0, display: String(counts.rejected ?? 0) },
  ];

  return (
    <AgPage>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="m-0 text-title-1-medium text-text-primary">Speaker bureau</h1>
          <p className="m-0 mt-1 max-w-3xl text-body-regular text-text-secondary">
            Speakers your clubs can book for their meetings. Clubs find them by topic, language and rating, book them, and
            rate the talk afterwards. Speakers proposed by clubs wait here for your approval.
          </p>
        </div>
        <ButtonLink href="#sb-form" leadingIcon={RiAddLine} onClick={reset}>Add a speaker</ButtonLink>
      </div>

      <AgBento>
        <AgCard className="min-w-0 lg:col-span-8">
          <AgSectionHead title="Speakers" hint={list ? `${list.length} shown` : "Loading"} />
          <div className="flex flex-col gap-4">
            <SearchFilters value={search} onChange={setSearch} withStatus />
            <EntryTable list={list} showStatus empty="No speakers match. Add one below, or clear the filters."
              actions={(e) => (
                <>
                  <Button variant="ghost" size="small" onClick={() => loadProfile(e.id)}>Ratings</Button>
                  {e.status !== "approved" && (
                    <Button variant="ghost" size="small" iconOnly leadingIcon={RiCheckLine} aria-label={`Approve ${e.name}`} onClick={() => setStatus(e, "approved")} />
                  )}
                  {e.status !== "rejected" && (
                    <Button variant="ghost" size="small" iconOnly leadingIcon={RiCloseLine} aria-label={`Reject ${e.name}`} onClick={() => setStatus(e, "rejected")} />
                  )}
                  <Button variant="ghost" size="small" iconOnly leadingIcon={RiPencilLine} aria-label={`Edit ${e.name}`}
                    onClick={() => { setEditing(e.id); setForm(toBureauForm(e)); setPhoto(null); document.getElementById("sb-form")?.scrollIntoView(); }} />
                  <Button variant="ghost" size="small" iconOnly leadingIcon={RiDeleteBinLine} aria-label={`Remove ${e.name}`} onClick={() => remove(e)} />
                </>
              )} />
            {profileId && <ProfilePanel profile={profile} onClose={() => setProfileId(null)} onHide={hide} />}
          </div>
        </AgCard>
        <div className="flex min-w-0 flex-col gap-4 lg:col-span-4">
          <AgCard>
            <AgSectionHead title="Bureau status" hint="Speakers in the list" />
            {list && list.length > 0
              ? <AgDonut items={mix} metric="speakers" total={String(list.length)} />
              : <p className="m-0 text-body-regular text-text-secondary">{list ? "No speakers yet. Add the first one below." : "Loading..."}</p>}
          </AgCard>
          <AgCard>
            <AgSectionHead title="How clubs use it" />
            <ol className="m-0 list-decimal space-y-2 ps-5 text-body-regular text-text-secondary">
              <li>You add speakers, or approve the ones clubs propose.</li>
              <li>Clubs search by topic, language and rating, and book a talk.</li>
              <li>After the talk the club rates it. You can hide a comment.</li>
            </ol>
          </AgCard>
        </div>
      </AgBento>

      <section id="sb-form" className="scroll-mt-6">
        <AgCard>
          <AgSectionHead title={editing ? "Edit speaker" : "Add a speaker"} hint="Contact details are shown to members of the district only" />
          <EntryForm form={form} onChange={setForm} onSubmit={save} onCancel={editing ? reset : undefined} busy={busy}
            editing={!!editing} submitLabel={editing ? "Save speaker" : "Add speaker"}
            extra={
              <div className="space-y-1.5 md:col-span-2">
                <Label htmlFor="sb-photo">Photo (JPG, PNG or WebP, up to 5 MB)</Label>
                <Input id="sb-photo" ref={fileInput} type="file" accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => setPhoto(e.target.files?.[0] ?? null)} />
              </div>
            } />
          {notice && <p className="m-0 mt-3 text-body-medium text-status-green-text" role="status">{notice}</p>}
        </AgCard>
      </section>

      <ErrorAlert open={!!error} title="Could not do that" description={error || ""} onOk={() => setError(null)} />
    </AgPage>
  );
}
