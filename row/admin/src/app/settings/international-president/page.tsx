"use client";

import { AgSectionHead } from "@/components/ag/AgUi";
import { SaHeader } from "@/app/settings/_ag/SaParts";
import { Button as BButton } from "@/components/base/buttons/button";
import { SkeletonText } from "@/components/base/skeleton/skeleton";
import { RiSave3Line } from "@remixicon/react";
import { AgCard } from "@/components/ag/AgUi";
import React, { useState, useEffect, useCallback, useRef } from "react";

import dynamic from "next/dynamic";

import { Input } from "@/app/settings/_ag/agUiCompat";
import { Label } from "@/app/settings/_ag/agUiCompat";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/app/settings/_ag/agUiCompat";
import SuccessAlert from "@/components/SuccessAlert";
import ErrorAlert from "@/components/ErrorAlert";
import RotaryLoader from "@/components/RotaryLoader";
import ProtectedRoute from "@/components/ProtectedRoute";
import ImageCropDialog from "@/components/ImageCropDialog";
import { useImageCropUpload } from "@/hooks/useImageCropUpload";
import { Camera } from "@/components/icons";
import { RotaryYear } from "@/types/rotaryYear";
import { getRotaryYears, getInternationalPresidentByYear, saveInternationalPresident, uploadInternationalPresidentPhoto, getPhotoUrl } from "@/services/api";
import "react-quill-new/dist/quill.snow.css";

const ReactQuill = dynamic(() => import("react-quill-new"), { ssr: false });

// The photo value can be EITHER a bare filename (just uploaded) or a full
// /Documents/WebsiteData/International_President/<file> URL (loaded from an existing record).
// Build a servable URL for both. IP_PREFIX is also used to normalise the value back to a bare
// filename before saving, so a re-save of a loaded record never double-prefixes the stored path.
const IP_PREFIX = "/Documents/WebsiteData/International_President/";
const ipPhotoSrc = (v: string | null): string => {
  if (!v) return "";
  if (v.startsWith("http") || v.startsWith("/")) return getPhotoUrl(v);
  return getPhotoUrl(`${IP_PREFIX}${v}`); // bare filename → add our upload folder
};
const ipPhotoFilename = (v: string | null): string | null => {
  if (!v) return v;
  const i = v.lastIndexOf(IP_PREFIX);
  return i >= 0 ? v.substring(i + IP_PREFIX.length) : v;
};

// Square (1:1) — the photo is displayed in a circular frame on both the admin
// form and the club/district websites.
const PHOTO_ASPECT = 1;
const PHOTO_MAX_WIDTH = 1200;

export default function InternationalPresidentPage() {
  const [years, setYears] = useState<RotaryYear[]>([]);
  const [selectedYearId, setSelectedYearId] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Form fields
  const [name, setName] = useState("");
  const [designation, setDesignation] = useState("");
  const [profilePhoto, setProfilePhoto] = useState<string | null>(null);
  const [description, setDescription] = useState("");

  // Crop dialog state
  const photoCrop = useImageCropUpload();
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Rich text editor — image upload uses our backend upload endpoint
  const editorContainerRef = useRef<HTMLDivElement>(null);
  const handlerAttachedRef = useRef(false);

  const quillModules = useRef({
    toolbar: {
      container: [
        ["bold", "italic", "underline"],
        [{ header: [1, 2, 3, false] }],
        [{ size: [] }],
        [{ color: [] }, { background: [] }],
        [{ list: "ordered" }, { list: "bullet" }],
        [{ align: [] }],
        ["link", "image"],
        ["clean"],
      ],
    },
  }).current;

  const getQuillInstance = useCallback(() => {
    const container = editorContainerRef.current;
    if (!container) return null;
    const qlContainer = container.querySelector(".ql-container");
    if (!qlContainer) return null;
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const QuillClass = require("quill").default || require("quill");
      return QuillClass.find(qlContainer);
    } catch { return null; }
  }, []);

  // Attach custom image handler to Quill so uploads go to our backend
  useEffect(() => {
    const timer = setTimeout(() => {
      if (handlerAttachedRef.current) return;
      const quill = getQuillInstance();
      if (!quill) return;
      handlerAttachedRef.current = true;
      const toolbar = quill.getModule("toolbar");
      if (toolbar) {
        toolbar.addHandler("image", () => {
          const input = document.createElement("input");
          input.setAttribute("type", "file");
          input.setAttribute("accept", "image/*");
          input.click();
          input.onchange = async () => {
            const file = input.files?.[0];
            if (!file) return;
            try {
              const result = await uploadInternationalPresidentPhoto(file);
              const range = quill.getSelection(true);
              const fullUrl = `${process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000"}${result.path}`;
              quill.insertEmbed(range.index, "image", fullUrl);
              quill.setSelection(range.index + 1);
            } catch {
              setErrorMessage("Failed to upload image.");
            }
          };
        });
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [getQuillInstance]);

  // Initial load — fetch years and default to current year
  useEffect(() => {
    (async () => {
      setLoading(true);
      try {
        const yrs = await getRotaryYears();
        setYears(yrs);
        const current = yrs.find((y: RotaryYear) => y.isCurrent) || yrs[0];
        if (current) setSelectedYearId(String(current.id));
      } catch (err: any) {
        setErrorMessage(err?.response?.data?.message || "Failed to load rotary years.");
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  // When year changes → fetch existing record
  useEffect(() => {
    if (!selectedYearId) return;
    (async () => {
      try {
        const record = await getInternationalPresidentByYear(Number(selectedYearId));
        if (record) {
          setName(record.name || "");
          setDesignation(record.designation || "");
          setProfilePhoto(record.profilePhoto || null);
          setDescription(record.description || "");
        } else {
          // Clear form if no existing record for this year
          setName("");
          setDesignation("");
          setProfilePhoto(null);
          setDescription("");
        }
      } catch (err: any) {
        setErrorMessage(err?.response?.data?.message || "Failed to load record for year.");
      }
    })();
  }, [selectedYearId]);

  const handleCropSave = async (blob: Blob) => {
    setUploading(true);
    try {
      const file = new File([blob], "ip-profile.png", { type: "image/png" });
      const { path } = await uploadInternationalPresidentPhoto(file);
      setProfilePhoto(path);
      photoCrop.cancel();
    } catch (err: any) {
      setErrorMessage(err?.response?.data?.message || "Failed to upload image.");
    } finally {
      setUploading(false);
    }
  };

  const handleSave = async () => {
    if (!selectedYearId) { setErrorMessage("Please select a rotary year."); return; }
    if (!name.trim()) { setErrorMessage("Name is required."); return; }
    setSaving(true);
    try {
      await saveInternationalPresident({
        yearId: Number(selectedYearId),
        name: name.trim(),
        designation: designation.trim() || null,
        // Always store filename-only — the record loads the photo as a full URL, so strip our
        // folder prefix here (backend does the same defensively) to avoid double-prefixing.
        profilePhotoPath: ipPhotoFilename(profilePhoto),
        description: description || null,
      });
      setSuccessMessage("Saved successfully.");
    } catch (err: any) {
      setErrorMessage(err?.response?.data?.message || "Failed to save.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <ProtectedRoute>
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-6">
        <SaHeader title="International President" lead="The RI President's profile for each Rotary year, shown on club and district websites."
          actions={!loading && <div className="w-56"><Select value={selectedYearId} onValueChange={setSelectedYearId}>
                    <SelectTrigger><SelectValue placeholder="Select year" /></SelectTrigger>
                    <SelectContent>
                      {years.map((y) => (
                        <SelectItem key={y.id} value={String(y.id)}>
                          {y.yearLabel}{y.isCurrent ? " (Current)" : ""}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select></div>} />

        {loading ? (
          <div className="grid gap-6 lg:grid-cols-3"><AgCard><SkeletonText lines={6} /></AgCard><AgCard className="lg:col-span-2"><SkeletonText lines={10} /></AgCard></div>
        ) : (
          <div className="grid items-start gap-6 lg:grid-cols-3">
            <AgCard ariaLabel="Profile photo">
              <AgSectionHead title="Profile photo" hint="JPG, JPEG, PNG or WEBP, max 5 MB. Crop and zoom before saving." />
              <div className="flex flex-col items-center gap-4 text-center">
                <div className="flex size-40 items-center justify-center overflow-hidden rounded-full border border-separator-border bg-background-secondary-default">
                  {profilePhoto ? (
                    // Use plain img so this works for both absolute and relative paths without Next/Image config churn
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={ipPhotoSrc(profilePhoto)} alt="Profile" className="h-full w-full object-cover" />
                  ) : (
                    <Camera className="h-10 w-10 text-text-secondary" />
                  )}
                </div>
                <div>
                  <p className="m-0 text-headline-medium text-text-primary">{name.trim() || "No name yet"}</p>
                  <p className="m-0 text-body-regular text-text-secondary">{designation.trim() || "Designation not set"}</p>
                </div>
                <input type="file" accept=".jpg,.jpeg,.png,.webp" className="hidden" ref={fileInputRef} onChange={(e) => { const f = e.target.files?.[0]; if (f) photoCrop.startCrop(f); e.target.value = ""; }} />
                <div className="flex flex-wrap justify-center gap-2">
                  <BButton type="button" variant="secondary" size="small" onClick={() => fileInputRef.current?.click()}>{profilePhoto ? "Change Photo" : "Upload Photo"}</BButton>
                  {profilePhoto && <BButton type="button" variant="ghost" size="small" onClick={() => setProfilePhoto(null)}>Remove</BButton>}
                </div>
                {photoCrop.error && <p className="m-0 text-caption-regular text-status-rose-text">{photoCrop.error}</p>}
              </div>
            </AgCard>

            <AgCard className="lg:col-span-2" ariaLabel="Profile">
              <AgSectionHead title="Profile" hint="Pick a year at the top right to view or edit that year's International President." />
              <div className="flex flex-col gap-5">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label>Name <span className="text-status-rose-text">*</span></Label>
                    <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g., Rtn. Mario César Martins de Camargo" />
                  </div>
                  <div className="space-y-1">
                    <Label>Designation</Label>
                    <Input value={designation} onChange={(e) => setDesignation(e.target.value)} placeholder="e.g., RI President 2025-26" />
                  </div>
                </div>
                <div className="space-y-1">
                  <Label>Description</Label>
                  <div ref={editorContainerRef} className="min-h-[200px]">
                    <ReactQuill
                      theme="snow"
                      value={description}
                      onChange={setDescription}
                      modules={quillModules}
                      placeholder="Write a biography, message, or any description"
                    />
                  </div>
                  <p className="m-0 text-caption-regular text-text-secondary">Supports bold, italic, headings, sizes, colours, alignment, lists, links and inline images.</p>
                </div>
                <div className="flex justify-end border-t border-separator-border pt-5">
                  <BButton onClick={handleSave} disabled={saving || !selectedYearId || !name.trim()} leadingIcon={saving ? undefined : RiSave3Line}>
                    {saving && <RotaryLoader size="sm" />}Save
                  </BButton>
                </div>
              </div>
            </AgCard>
          </div>
        )}

        {/* Crop dialog */}
        <ImageCropDialog
          open={photoCrop.open}
          imageSrc={photoCrop.imageSrc}
          aspect={PHOTO_ASPECT}
          maxOutputWidth={PHOTO_MAX_WIDTH}
          title="Crop Profile Photo"
          saving={uploading}
          onCancel={photoCrop.cancel}
          onSave={handleCropSave}
        />

        <SuccessAlert open={!!successMessage} title="Success" description={successMessage || ""} onOk={() => setSuccessMessage(null)} />
        <ErrorAlert open={!!errorMessage} title="Error" description={errorMessage || ""} onOk={() => setErrorMessage(null)} />
      </div>
    </ProtectedRoute>
  );
}
