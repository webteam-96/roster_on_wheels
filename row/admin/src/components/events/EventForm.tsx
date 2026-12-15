"use client";

// Create and edit form of an Events event (SaveEventRequest). Sends "" to clear a text field, as Events expects.

import { FormEvent, ReactNode, useState } from "react";
import { AgCard, AgSectionHead } from "@/components/ag/AgUi";
import { Button } from "@/components/base/buttons/button";
import { Switch } from "@/components/base/switch/switch";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { localInput, toUtc } from "@/lib/surveys";
import { EventImageField } from "@/components/events/EventImageField";
import { EventsApiError } from "@/lib/events/http";
import { KIND_LABEL, type EventDetail, type EventGroup, type EventKind, type SaveEvent } from "@/lib/events/events";

interface Props {
  event?: EventDetail | null;
  groups: EventGroup[];
  saving: boolean;
  error: unknown;
  submitLabel: string;
  onSubmit: (body: SaveEvent) => void;
}

type TextKey = "name" | "venue" | "city" | "tagline" | "description" | "organizerName" | "contactEmail" | "contactPhone" | "website" | "registrationClosedMessage";

// No web address field (Events D-57, 9 Dec catch-up): the server makes it from the name on create and never changes it.
export default function EventForm({ event, groups, saving, error, submitLabel, onSubmit }: Props) {
  const [f, setF] = useState(() => ({
    name: event?.name ?? "",
    kind: (event?.kind ?? "registrant") as EventKind,
    eventGroupId: event?.eventGroupId ?? "",
    startsOn: event?.startsOn ?? "",
    endsOn: event?.endsOn ?? "",
    venue: event?.venue ?? "",
    city: event?.city ?? "",
    tagline: event?.tagline ?? "",
    description: event?.description ?? "",
    organizerName: event?.organizerName ?? "",
    contactEmail: event?.contactEmail ?? "",
    contactPhone: event?.contactPhone ?? "",
    website: event?.website ?? "",
    logoUrl: event?.logoUrl ?? "",
    bannerUrl: event?.bannerUrl ?? "",
    inviteOnly: event?.registrationVisibility === "invited_only",
    inApp: event?.mobileAppEnabled ?? true,
    registrationEnabled: event?.registrationEnabled ?? true,
    opensAt: event?.registrationOpensAt ? localInput(new Date(event.registrationOpensAt)) : "",
    closesAt: event?.registrationClosesAt ? localInput(new Date(event.registrationClosesAt)) : "",
    maxRegistrations: event?.maxRegistrations ? String(event.maxRegistrations) : "",
    registrationClosedMessage: event?.registrationClosedMessage ?? "",
  }));
  const [uploads, setUploads] = useState(0);
  const onUpload = (busy: boolean) => setUploads((n) => n + (busy ? 1 : -1));
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((p) => ({ ...p, [k]: v }));
  const fields = error instanceof EventsApiError ? error.fields ?? {} : {};
  const fieldError = (k: string) => fields[k]?.[0] ?? fields[k.charAt(0).toUpperCase() + k.slice(1)]?.[0];

  function submit(e: FormEvent) {
    e.preventDefault();
    const body: SaveEvent = {
      name: f.name.trim(),
      kind: f.kind,
      startsOn: f.startsOn,
      endsOn: f.endsOn,
      venue: f.venue.trim(),
      city: f.city.trim(),
      tagline: f.tagline.trim(),
      description: f.description.trim(),
      organizerName: f.organizerName.trim(),
      contactEmail: f.contactEmail.trim(),
      contactPhone: f.contactPhone.trim(),
      website: f.website.trim(),
      logoUrl: f.logoUrl,
      bannerUrl: f.bannerUrl,
      registrationVisibility: f.inviteOnly ? "invited_only" : "public",
      registrationEnabled: f.registrationEnabled,
      registrationOpensAt: toUtc(f.opensAt),
      registrationClosesAt: toUtc(f.closesAt),
      maxRegistrations: Number(f.maxRegistrations) || 0,
      registrationClosedMessage: f.registrationClosedMessage.trim(),
    };
    if (!event?.id || event.canEditMobileAppAccess) body.mobileAppEnabled = f.inApp;
    // Only a change is sent: an admin who cannot list the org's groups must not clear the event's group.
    if (f.eventGroupId !== (event?.eventGroupId ?? "")) body.eventGroupId = f.eventGroupId;
    onSubmit(body);
  }

  const text = (k: TextKey, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <Field label={label} id={k} error={fieldError(k)}>
      <Input id={k} value={f[k]} onChange={(e) => set(k, e.target.value)} {...props} />
    </Field>
  );

  return (
    <form onSubmit={submit} className="flex flex-col gap-6">
      <AgCard>
        <AgSectionHead title="Event details" hint="Name, dates, place and who to contact. Shown on the event page and in the app." />
        <div className="grid gap-4 sm:grid-cols-2">
          {text("name", "Event name", { required: true, maxLength: 190 })}
          <Field label="Type" id="kind">
            <NativeSelect id="kind" value={f.kind} onChange={(e) => set("kind", e.target.value as EventKind)}>
              {(Object.keys(KIND_LABEL) as EventKind[]).map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}
            </NativeSelect>
          </Field>
          <Field label="Event group" id="group">
            <NativeSelect id="group" value={f.eventGroupId} onChange={(e) => set("eventGroupId", e.target.value)}>
              <option value="">None</option>
              {event?.eventGroupId && !groups.some((g) => g.id === event.eventGroupId) && (
                <option value={event.eventGroupId}>{event.eventGroupName ?? "Current group"}</option>
              )}
              {groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
            </NativeSelect>
          </Field>
          <Field label="Starts on" id="startsOn" error={fieldError("startsOn")}>
            <Input id="startsOn" type="date" value={f.startsOn} onChange={(e) => set("startsOn", e.target.value)} />
          </Field>
          <Field label="Ends on" id="endsOn" error={fieldError("endsOn")}>
            <Input id="endsOn" type="date" value={f.endsOn} onChange={(e) => set("endsOn", e.target.value)} />
          </Field>
          {text("venue", "Venue", { maxLength: 190 })}
          {text("city", "City", { maxLength: 120 })}
          <div className="sm:col-span-2">{text("tagline", "Tagline", { maxLength: 255 })}</div>
          <div className="sm:col-span-2">
            <Field label="Description" id="description" error={fieldError("description")}>
              <Textarea id="description" rows={5} maxLength={16000} value={f.description} onChange={(e) => set("description", e.target.value)} />
            </Field>
          </div>
          {text("organizerName", "Organised by", { maxLength: 190 })}
          {text("contactEmail", "Contact email", { type: "email", maxLength: 254 })}
          {text("contactPhone", "Contact phone", { maxLength: 32 })}
          {text("website", "Website", { type: "url", maxLength: 255 })}
          <EventImageField id="logoUrl" label="Logo" hint="JPG, PNG, GIF or WEBP. The event needs a logo or a banner before it can go live."
            value={f.logoUrl} error={fieldError("logoUrl")} onChange={(v) => set("logoUrl", v)} onBusy={onUpload} />
          <EventImageField id="bannerUrl" label="Banner" hint="A wide picture shown at the top of the event page."
            value={f.bannerUrl} error={fieldError("bannerUrl")} onChange={(v) => set("bannerUrl", v)} onBusy={onUpload} />
        </div>
      </AgCard>

      <AgCard>
        <AgSectionHead title="Registration" hint="Who can register, when, and how many places there are." />
        <div className="grid gap-4 sm:grid-cols-2">
          <Toggle id="inviteOnly" label="Invited members only" hint="Only people on the event's invite list can register." checked={f.inviteOnly} onChange={(v) => set("inviteOnly", v)} />
          <Toggle
            id="inApp"
            label="Show in the ROW app"
            hint={event && !event.canEditMobileAppAccess ? "Only Events staff can change this for this event." : "Members see the event in the app's Events tab."}
            checked={f.inApp}
            disabled={!!event && !event.canEditMobileAppAccess}
            onChange={(v) => set("inApp", v)}
          />
          <Toggle id="regOn" label="Registration open" hint="Turn off to stop new registrations." checked={f.registrationEnabled} onChange={(v) => set("registrationEnabled", v)} />
          <Field label="Most registrations (empty for no limit)" id="max" error={fieldError("maxRegistrations")}>
            <Input id="max" type="number" min={0} value={f.maxRegistrations} onChange={(e) => set("maxRegistrations", e.target.value)} />
          </Field>
          <Field label="Registration opens" id="opens" error={fieldError("registrationOpensAt")}>
            <Input id="opens" type="datetime-local" value={f.opensAt} onChange={(e) => set("opensAt", e.target.value)} />
          </Field>
          <Field label="Registration closes" id="closes" error={fieldError("registrationClosesAt")}>
            <Input id="closes" type="datetime-local" value={f.closesAt} onChange={(e) => set("closesAt", e.target.value)} />
          </Field>
          <div className="sm:col-span-2">{text("registrationClosedMessage", "Message when registration is closed", { maxLength: 500 })}</div>
        </div>
      </AgCard>

      <div className="flex justify-end">
        <Button type="submit" disabled={saving || uploads > 0 || !f.name.trim()}>{saving ? "Saving..." : submitLabel}</Button>
      </div>
    </form>
  );
}

function Field({ label, id, error, children }: { label: string; id: string; error?: string; children: ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {error && <p className="m-0 text-caption-1-medium text-text-error-primary">{error}</p>}
    </div>
  );
}

export function Toggle({ id, label, hint, checked, disabled, onChange }: {
  id: string; label: string; hint?: string; checked: boolean; disabled?: boolean; onChange: (v: boolean) => void;
}) {
  return (
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <span id={`${id}-label`} className="block text-body-medium text-text-primary">{label}</span>
        {hint && <p id={`${id}-hint`} className="m-0 mt-0.5 text-caption-1-medium text-text-secondary">{hint}</p>}
      </div>
      <Switch id={id} aria-labelledby={`${id}-label`} aria-describedby={hint ? `${id}-hint` : undefined} isSelected={checked} isDisabled={disabled} onChange={onChange} />
    </div>
  );
}
