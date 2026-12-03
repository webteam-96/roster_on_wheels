"use client";

// Shared AG layout for the district Add / Edit web link pages. Presentational only: each page keeps its own state,
// loading, validation and save call, and passes values + setters in.
import dynamic from "next/dynamic";
import type { ReactNode } from "react";
import { RiArrowLeftLine } from "@remixicon/react";
import { AgCard, AgSectionHead } from "@/components/ag/AgUi";
import { Button } from "@/components/base/buttons/button";
import { Input } from "@/components/base/input/input";
import { Label } from "@/components/base/input/label";
import { HintText } from "@/components/base/input/hint-text";
import { Select, SelectItem } from "@/components/base/select/select";
import { Switch } from "@/components/base/switch/switch";
import { FieldInput } from "@/app/club-admin-dashboard/volunteers/boardFields";
import "react-quill-new/dist/quill.snow.css";

const ReactQuill = dynamic(() => import("react-quill-new"), { ssr: false });
const quillModules = { toolbar: [["bold", "italic", "underline"], [{ list: "ordered" }, { list: "bullet" }], ["link"], ["clean"]] };
const fileInputClass = "block w-full rounded-2lg bg-background-primary-default p-1.5 text-body-regular text-text-primary ring-1 ring-inset ring-border-button-default file:mr-3 file:rounded-lg file:border-0 file:bg-background-tertiary-default file:px-2 file:py-1 file:text-body-medium file:text-text-primary";

export function linkTypeOptions(level: number): string[] {
  if (level === 1) return ["None", "Page", "URL", "PDF"];
  if (level === 2) return ["URL", "PDF"];
  return [];
}

export function WebLinkPageHeader({ title, level, onBack }: { title: string; level: number; onBack: () => void }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <h1 className="m-0 text-title-1-medium text-text-primary">{title}</h1>
        <p className="m-0 mt-1 max-w-[680px] text-body-regular text-text-secondary">
          {level === 1 ? "Level 1: a module on the district website, with its own logo, banner and page." : `Level ${level}: an entry inside its parent module.`}
        </p>
      </div>
      <Button variant="secondary" leadingIcon={RiArrowLeftLine} onClick={onBack}>Back</Button>
    </header>
  );
}

function Preview({ src, alt, note, wide }: { src: string; alt: string; note: string; wide?: boolean }) {
  return (
    <div className="flex items-center gap-3">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt={alt} className={wide ? "h-16 w-40 rounded-lg border border-separator-border object-cover" : "h-16 w-16 rounded-lg border border-separator-border object-cover"} />
      <span className="text-caption-1-regular text-text-secondary">{note}</span>
    </div>
  );
}

export interface WebLinkFormBodyProps {
  level: number;
  title: string; setTitle: (v: string) => void;
  writeup: string; setWriteup: (v: string) => void;
  linkType: string; setLinkType: (v: string) => void;
  linkUrl: string; setLinkUrl: (v: string) => void;
  youtubeUrl: string; setYoutubeUrl: (v: string) => void;
  buttonText: string; setButtonText: (v: string) => void;
  sortOrder: number; setSortOrder: (v: number) => void;
  isActive: boolean; setIsActive: (v: boolean) => void;
  setLogo: (f: File | null) => void;
  setBanner: (f: File | null) => void;
  pdf: File | null; setPdf: (f: File | null) => void;
  logoPreviewUrl: string | null;
  bannerPreviewUrl: string | null;
  existingLogo?: string | null;
  existingBanner?: string | null;
  existingPdf?: string | null;
  mediaUrl?: (p?: string | null) => string;
  actions: ReactNode;
}

export function WebLinkFormBody(p: WebLinkFormBodyProps) {
  const showLinkTypeSelect = p.level <= 2;
  const showUrl = p.linkType === "URL" || p.level === 3;
  const showPdf = p.linkType === "PDF" && p.level <= 2;
  const media = p.mediaUrl ?? ((x?: string | null) => x ?? "");

  return (
    <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
      <AgCard className="min-w-0 lg:col-span-8">
        <AgSectionHead title="Content" hint="What visitors read when they open this link." />
        <div className="flex flex-col gap-4">
          <Input label="Title" isRequired value={p.title} onChange={p.setTitle} placeholder="Web link title" />
          <div className="flex flex-col gap-1.5">
            <Label>{p.level === 1 ? "Writeup / About" : "About"}</Label>
            <div className="min-h-[220px] [&_.ql-container]:min-h-[180px] [&_.ql-container]:rounded-b-lg [&_.ql-toolbar]:rounded-t-lg">
              <ReactQuill theme="snow" value={p.writeup} onChange={p.setWriteup} modules={quillModules} placeholder="Enter content..." />
            </div>
          </div>
        </div>
      </AgCard>

      <div className="flex min-w-0 flex-col gap-4 lg:col-span-4">
        <AgCard>
          <AgSectionHead title="Link" />
          <div className="flex flex-col gap-4">
            {showLinkTypeSelect && (
              <Select label="Link type" placeholder="Select link type" className="w-full" selectedKey={p.linkType}
                onSelectionChange={(k) => { if (k != null) p.setLinkType(String(k)); }}>
                {linkTypeOptions(p.level).map((opt) => <SelectItem key={opt} id={opt}>{opt}</SelectItem>)}
              </Select>
            )}
            {showUrl && <Input label="URL" type="url" value={p.linkUrl} onChange={p.setLinkUrl} placeholder="https://example.com" />}
            {showPdf && (
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="wl-pdf">PDF file</Label>
                {p.existingPdf && !p.pdf && (
                  <a href={media(p.existingPdf)} target="_blank" rel="noopener noreferrer" className="truncate text-caption-1-medium text-text-primary underline">
                    {p.existingPdf.split("/").pop()}
                  </a>
                )}
                <input id="wl-pdf" type="file" accept=".pdf" onChange={(e) => p.setPdf(e.target.files?.[0] || null)} className={fileInputClass} />
                <HintText>Allowed: PDF only</HintText>
              </div>
            )}
            {p.level === 1 && <Input label="YouTube video link" value={p.youtubeUrl} onChange={p.setYoutubeUrl} placeholder="https://youtube.com/watch?v=..." />}
            {p.level >= 2 && <Input label="Button text" value={p.buttonText} onChange={p.setButtonText} placeholder="For example Read more" />}
            <div className="grid grid-cols-2 items-end gap-4">
              <FieldInput label="Sort order" type="number" min={0} value={String(p.sortOrder)} onChange={(v) => p.setSortOrder(Number(v))} />
              <div className="flex h-10 items-center"><Switch isSelected={p.isActive} onChange={p.setIsActive}>Active</Switch></div>
            </div>
          </div>
        </AgCard>

        <AgCard>
          <AgSectionHead title="Images" hint="JPG, JPEG, PNG, GIF or WEBP." />
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="wl-logo">{p.level === 1 ? "Module logo" : "Logo"}</Label>
              {p.logoPreviewUrl ? <Preview src={p.logoPreviewUrl} alt="New logo preview" note="New logo, replaces the current one on save" />
                : p.existingLogo ? <Preview src={media(p.existingLogo)} alt="Current logo" note="Current logo" /> : null}
              <input id="wl-logo" type="file" accept=".jpg,.jpeg,.png,.gif,.webp" onChange={(e) => p.setLogo(e.target.files?.[0] || null)} className={fileInputClass} />
            </div>
            {p.level === 1 && (
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="wl-banner">Banner</Label>
                {p.bannerPreviewUrl ? <Preview wide src={p.bannerPreviewUrl} alt="New banner preview" note="New banner, replaces the current one on save" />
                  : p.existingBanner ? <Preview wide src={media(p.existingBanner)} alt="Current banner" note="Current banner" /> : null}
                <input id="wl-banner" type="file" accept=".jpg,.jpeg,.png,.gif,.webp" onChange={(e) => p.setBanner(e.target.files?.[0] || null)} className={fileInputClass} />
              </div>
            )}
          </div>
        </AgCard>
      </div>

      <div className="flex flex-wrap justify-end gap-2 lg:col-span-12">{p.actions}</div>
    </div>
  );
}
