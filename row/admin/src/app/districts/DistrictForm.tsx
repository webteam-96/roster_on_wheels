"use client";

// Shared layout for the New / Edit district forms (AG design, 3 Dec). State and API calls stay in each page; this
// only lays the same fields out: details on a two-column grid, the logo in its own card, actions bottom-right.
import type { ChangeEvent, FormEvent } from "react";
import { AgCard, AgPage, AgSectionHead } from "@/components/ag/AgUi";
import { Button } from "@/components/base/buttons/button";
import { Input } from "@/components/base/input/input";
import { Select, SelectItem } from "@/components/base/select/select";
import { Checkbox } from "@/components/base/checkbox/checkbox";
import { getPhotoUrl } from "@/services/api";
import { ZoneListItem } from "@/types/zone";
import { COUNTRIES } from "@/constants/countries";
import { currencyOptions } from "@/lib/currency";
import DistrictTimeZoneField from "@/components/DistrictTimeZoneField";
import { Camera } from "@/components/icons";
import { PageHead } from "@/app/districts/agAdminParts";

export interface DistrictFormProps {
  title: string;
  lead: string;
  backUrl: string;
  submitLabel: string;
  countryHint: string;
  onSubmit: (e: FormEvent) => void;
  onCancel: () => void;
  loading: boolean;
  uploading: boolean;
  logoPath: string | null;
  onLogoUpload: (e: ChangeEvent<HTMLInputElement>) => void;
  zoneLocked: boolean;
  zoneName: string;
  zones: ZoneListItem[];
  zoneId: string; setZoneId: (v: string) => void;
  country: string; setCountry: (v: string) => void;
  defaultCurrency: string; setDefaultCurrency: (v: string) => void;
  timezone: string; setTimezone: (v: string) => void;
  districtNumber: string; setDistrictNumber: (v: string) => void;
  isActive: boolean; setIsActive: (v: boolean) => void;
}

const hint = "m-0 mt-1.5 text-caption-1-medium text-text-secondary";

export default function DistrictForm(p: DistrictFormProps) {
  return (
    <form onSubmit={p.onSubmit}>
      <AgPage>
        <PageHead title={p.title} lead={p.lead} back={p.backUrl} />
        <div className="grid gap-4 lg:grid-cols-12">
          <AgCard className="lg:col-span-8">
            <AgSectionHead title="District details" hint="Fields marked * are required." />
            <div className="grid gap-4 sm:grid-cols-2">
              <Input label="District number" value={p.districtNumber} onChange={p.setDistrictNumber} placeholder="e.g., 3131" isRequired hint={p.districtNumber.trim() ? undefined : "District Number is required"} />
              <div>
                {p.zoneLocked ? (
                  <Input label="Zone *" value={p.zoneName} isDisabled />
                ) : (
                  <Select label="Zone *" placeholder="Select a zone" selectedKey={p.zoneId || null} onSelectionChange={(k) => p.setZoneId(k == null ? "" : String(k))}>
                    {p.zones.map((z) => <SelectItem key={z.id} id={String(z.id)} textValue={z.zoneName}>{z.zoneName}</SelectItem>)}
                  </Select>
                )}
                {!p.zoneLocked && !p.zoneId && <p className={hint}>Zone is required</p>}
              </div>
              <div>
                <Select label="Country *" placeholder="Select a country" selectedKey={p.country || null} onSelectionChange={(k) => p.setCountry(k == null ? "" : String(k))}>
                  {COUNTRIES.map((c) => <SelectItem key={c} id={c} textValue={c}>{c}</SelectItem>)}
                </Select>
                {p.countryHint && <p className={hint}>{p.countryHint}</p>}
              </div>
              <div>
                <Select label="Default currency" placeholder="Select a default currency" selectedKey={p.defaultCurrency || null} onSelectionChange={(k) => p.setDefaultCurrency(k == null ? "" : String(k))}>
                  {currencyOptions().map((c) => <SelectItem key={c.code} id={c.code} textValue={c.label}>{c.label}</SelectItem>)}
                </Select>
                <p className={hint}>Pre-selected on project-add forms for clubs in this district</p>
              </div>
              <DistrictTimeZoneField value={p.timezone} onChange={p.setTimezone} />
              <div className="flex items-end pb-2">
                <Checkbox isSelected={p.isActive} onChange={p.setIsActive}>Active</Checkbox>
              </div>
            </div>
          </AgCard>
          <AgCard className="lg:col-span-4">
            <AgSectionHead title="District logo" hint="Allowed: JPG, JPEG, PNG, GIF, WEBP" />
            <div className="flex items-center gap-4">
              <div className="relative flex size-24 shrink-0 items-center justify-center overflow-hidden rounded-full border border-dashed border-border-button-hover bg-background-secondary-default text-text-tertiary">
                {p.logoPath
                  // eslint-disable-next-line @next/next/no-img-element
                  ? <img src={getPhotoUrl(p.logoPath)} alt="District logo" className="size-full object-cover" />
                  : <Camera className="size-9" aria-hidden />}
                {p.uploading && <span className="absolute inset-0 flex items-center justify-center bg-background-primary-default/80 text-caption-1-medium text-text-primary">Uploading</span>}
              </div>
              <input type="file" accept=".jpg,.jpeg,.png,.gif,.webp" className="hidden" id="logo-upload" onChange={p.onLogoUpload} />
              <Button variant="secondary" size="small" leadingIcon={Camera} onClick={() => document.getElementById("logo-upload")?.click()} disabled={p.uploading}>
                {p.logoPath ? "Change logo" : "Upload logo"}
              </Button>
            </div>
          </AgCard>
        </div>
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="secondary" onClick={p.onCancel}>Cancel</Button>
          <Button type="submit" disabled={p.loading}>{p.loading ? "Saving" : p.submitLabel}</Button>
        </div>
      </AgPage>
    </form>
  );
}
