"use client";

/**
 * Announcements v2 — Edit Announcement.
 *
 * Same data semantics as the v1 edit page: every field, every API call, every
 * validation rule is preserved verbatim (including the "originalDateTime
 * grace" so existing past dates are allowed when unchanged). Only the visual
 * presentation differs (V2FormShell wrapper, dot-accented section headers,
 * sticky save bar).
 *
 * v2 reads ONLY `?returnTo=` — no `returnUrl`, no `backUrl`.
 */

import { useEffect, useRef, useState } from "react";
import DateField from "@/components/DateField";
import { useParams } from "next/navigation";
import {
  Upload, X, Plus, Trash2, FileText, Bell, Image as ImageIcon,
} from "@/components/icons";
import {
  getClub,
  getAnnouncement,
  updateAnnouncement,
  uploadAnnouncementImage,
} from "@/services/api";
import V2FormShell, { useV2ReturnTo } from "@/components/v2/V2FormShell";
import ClubAdminShell from "@/components/v2/ClubAdminShell";
import RotaryLoader from "@/components/RotaryLoader";
import SuccessAlert from "@/components/SuccessAlert";
import ErrorAlert from "@/components/ErrorAlert";
import ProtectedRoute from "@/components/ProtectedRoute";
import RecipientBadge from "@/components/RecipientBadge";
import { toLocalDateParts } from "@/lib/dateUtils";
import { useSyncClubIdFromUrl } from "@/hooks/useSyncClubIdFromUrl";
import ImageCropDialog from "@/components/ImageCropDialog";
import { useImageCropUpload } from "@/hooks/useImageCropUpload";
import { TEXT_INPUT_REGEX } from "@/lib/textInput";
import { ListPageSkeleton } from "@/components/row/AppKit";

// The attached image is shown as a landscape poster on the detail view and is
// pushed out with email notifications — locked to 4:3 at 1200×900.
const IMAGE_ASPECT = 4 / 3;
const IMAGE_MAX_WIDTH = 1200;

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000";

function FieldLabel({
  children, hint, required = false,
}: { children: React.ReactNode; hint?: string; dot: string; required?: boolean }) {
  return (
    <div className="mb-1.5 flex items-center gap-1.5">
      <label className="text-body-medium text-text-primary">
        {children}
        {required && <span className="ml-0.5 text-destructive">*</span>}
        {hint && <span className="text-text-tertiary font-normal ml-1">{hint}</span>}
      </label>
    </div>
  );
}

function SectionCard({
  number, icon: Icon, title, children,
}: { number: number; icon: React.ElementType; title: string; dot: string; children: React.ReactNode }) {
  return (
    <div className="rounded-2lg border border-border-button-default bg-background-primary-default overflow-hidden mb-4 shadow-[var(--row-card-shadow)]">
      <div className="flex items-center gap-3 px-6 py-4 border-b border-separator-border">
        <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-accent-950 text-caption-1-medium text-yellow-300 tabular-nums">{number}</span>
        <Icon className="size-4 shrink-0 text-text-tertiary" aria-hidden />
        <h3 className="text-headline-semibold text-accent-950">{title}</h3>
      </div>
      <div className="p-6">{children}</div>
    </div>
  );
}

type ReminderItem = {
  id: string;
  date: string;
  time: string;
};

export default function AnnouncementsV2EditPage() {
  useSyncClubIdFromUrl();
  const params = useParams();
  const clubId = Number(params.id);
  const announcementId = Number(params.announcementId);
  const { navigateAfterSave } = useV2ReturnTo(`/clubs/${clubId}/announcements/v2`);

  const [clubName, setClubName] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [imagePath, setImagePath] = useState<string | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [imageUploading, setImageUploading] = useState(false);
  const [publishDate, setPublishDate] = useState("");
  const [publishTime, setPublishTime] = useState("");
  const [expiryDate, setExpiryDate] = useState("");
  const [expiryTime, setExpiryTime] = useState("");
  const [isDisplayOnBanner, setIsDisplayOnBanner] = useState(false);
  const [isSendEmail, setIsSendEmail] = useState(false);
  const [isRepeatNotification, setIsRepeatNotification] = useState(false);
  const [reminders, setReminders] = useState<ReminderItem[]>([]);

  // Track originals to allow existing past dates (only block future moves into the past).
  const [originalPublishDateTime, setOriginalPublishDateTime] = useState("");
  const [originalExpiryDateTime, setOriginalExpiryDateTime] = useState("");

  const imageInputRef = useRef<HTMLInputElement>(null);
  const imageCrop = useImageCropUpload();

  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [showSuccessDialog, setShowSuccessDialog] = useState(false);

  useEffect(() => {
    async function init() {
      try {
        const [club, ann] = await Promise.all([
          getClub(clubId),
          getAnnouncement(clubId, announcementId),
        ]);
        setClubName(club.clubName);

        setTitle(ann.title || "");
        setDescription(ann.description || "");
        setImagePath(ann.imagePath || null);
        if (ann.imagePath) setImagePreview(`${API_URL}${ann.imagePath}`);

        if (ann.publishDateTime) {
          const { date: pd, time: pt } = toLocalDateParts(ann.publishDateTime);
          setPublishDate(pd);
          setPublishTime(pt);
          setOriginalPublishDateTime(`${pd}T${pt}:00`);
        }

        if (ann.expiryDateTime) {
          const { date: ed, time: et } = toLocalDateParts(ann.expiryDateTime);
          setExpiryDate(ed);
          setExpiryTime(et);
          setOriginalExpiryDateTime(`${ed}T${et}:00`);
        }

        setIsDisplayOnBanner(ann.isDisplayOnBanner);
        setIsSendEmail(ann.isSendEmail ?? false);
        setIsRepeatNotification(ann.isRepeatNotification);

        if (ann.reminders && ann.reminders.length > 0) {
          setReminders(ann.reminders.map((r) => {
            const { date, time } = toLocalDateParts(r.reminderDateTime);
            return { id: String(r.id), date, time };
          }));
        }
      } catch (err: unknown) {
        const e = err as { response?: { data?: { message?: string } } };
        setErrorMessage(e?.response?.data?.message || "Failed to load announcement.");
      } finally {
        setLoading(false);
      }
    }
    init();
  }, [clubId, announcementId]);

  const handleTitleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    if (TEXT_INPUT_REGEX.test(val)) setTitle(val);
  };

  const handleDescriptionChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const val = e.target.value;
    if (TEXT_INPUT_REGEX.test(val)) setDescription(val);
  };

  const handleCroppedImage = async (blob: Blob) => {
    const file = new File([blob], `announcement-${Date.now()}.png`, { type: "image/png" });
    setImagePreview(URL.createObjectURL(file));
    setImageUploading(true);
    try {
      const result = await uploadAnnouncementImage(clubId, file);
      setImagePath(result.path);
    } catch {
      setImagePreview(null);
      setImagePath(null);
      setErrorMessage("Failed to upload image.");
    } finally {
      setImageUploading(false);
      imageCrop.cancel();
    }
  };

  const removeImage = () => {
    setImagePath(null);
    setImagePreview(null);
  };

  const addReminder = () => {
    setReminders((prev) => [
      ...prev,
      { id: Math.random().toString(36).substring(7), date: "", time: "" },
    ]);
  };

  const updateReminder = (id: string, field: "date" | "time", value: string) => {
    setReminders((prev) => prev.map((r) => r.id === id ? { ...r, [field]: value } : r));
  };

  const removeReminder = (id: string) => {
    setReminders((prev) => prev.filter((r) => r.id !== id));
  };

  const handleSave = async () => {
    if (!title.trim()) { setErrorMessage("Title is required."); return; }
    if (title.trim().length > 50) { setErrorMessage("Title must be 50 characters or less."); return; }
    if (!publishDate || !publishTime) { setErrorMessage("Publish Date & Time is required."); return; }
    const publishDTStr = `${publishDate}T${publishTime}:00`;
    const publishDT = new Date(publishDTStr);
    if (publishDTStr !== originalPublishDateTime && publishDT < new Date()) {
      setErrorMessage("Publish Date & Time cannot be in the past."); return;
    }
    if (!expiryDate || !expiryTime) { setErrorMessage("Expiry Date & Time is required."); return; }
    const expiryDTStr = `${expiryDate}T${expiryTime}:00`;
    const expiryDT = new Date(expiryDTStr);
    if (expiryDTStr !== originalExpiryDateTime && expiryDT < new Date()) {
      setErrorMessage("Expiry Date & Time cannot be in the past."); return;
    }
    if (expiryDT < publishDT) { setErrorMessage("Expiry Date & Time must be on or after Publish Date & Time."); return; }
    if (imageUploading) { setErrorMessage("Please wait for image to finish uploading."); return; }

    if (isRepeatNotification && reminders.length > 0) {
      for (const r of reminders) {
        if (r.date && r.time) {
          const reminderDT = new Date(`${r.date}T${r.time}:00`);
          if (reminderDT <= publishDT) {
            setErrorMessage("Repeat Notification date and time must be after the Publish Date & Time.");
            return;
          }
          if (reminderDT >= expiryDT) {
            setErrorMessage("Repeat Notification date and time must be before the Expiry Date & Time.");
            return;
          }
        }
      }
    }

    const reminderStrings: string[] | null = isRepeatNotification && reminders.length > 0
      ? reminders.filter((r) => r.date && r.time).map((r) => `${r.date}T${r.time}:00`)
      : null;

    setSaving(true);
    try {
      await updateAnnouncement(clubId, announcementId, {
        title: title.trim(),
        description: description.trim() || null,
        imagePath,
        publishDateTime: publishDTStr,
        expiryDateTime: expiryDTStr,
        isDisplayOnBanner,
        isSendEmail,
        isRepeatNotification,
        reminders: reminderStrings,
      });
      setSuccessMessage("Announcement updated successfully.");
      setShowSuccessDialog(true);
    } catch (err: unknown) {
      const e = err as { response?: { data?: { message?: string } } };
      setErrorMessage(e?.response?.data?.message || "Failed to update announcement.");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <ProtectedRoute>
        <div className="flex items-center justify-center py-20">
          <ListPageSkeleton />
        </div>
      </ProtectedRoute>
    );
  }

  return (
    <ProtectedRoute>
      <ClubAdminShell
        pageTitle="Edit Announcement"
        activeNavHref="/club-admin-dashboard/communication"
      >
      <V2FormShell
        title="Edit Announcement"
        subtitle={clubName}
        defaultBack={`/clubs/${clubId}/announcements/v2`}
        saving={saving}
        saveLabel="Update Announcement"
        onSave={handleSave}
      >
        <div className="">
        <div className="min-w-0">
        {/* 1. Announcement Details */}
        <SectionCard number={1} icon={FileText} title="Announcement Details" dot="bg-accent-700">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <FieldLabel hint="(max 50 chars)" dot="bg-accent-700" required>Title</FieldLabel>
              <input
                type="text"
                value={title}
                onChange={handleTitleChange}
                placeholder="Announcement title"
                maxLength={50}
                className="w-full px-3 py-2 text-sm border border-separator-border rounded-2lg outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring"
              />
              <p className="text-xs text-text-tertiary text-right mt-0.5">{title.length}/50</p>
            </div>
            <div className="sm:col-span-2">
              <FieldLabel hint="(max 520 chars)" dot="bg-accent-700">Description</FieldLabel>
              <textarea
                value={description}
                onChange={handleDescriptionChange}
                placeholder="Describe the announcement…"
                rows={4}
                maxLength={520}
                className="w-full px-3 py-2 text-sm border border-separator-border rounded-2lg outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring"
              />
              <p className="text-xs text-text-tertiary text-right mt-0.5">{description.length}/520</p>
            </div>
            <div>
              <FieldLabel dot="bg-accent-700" required>Publish Date</FieldLabel>
              <DateField value={publishDate} onChange={setPublishDate} className="w-full px-3 py-2 text-sm border border-separator-border rounded-2lg outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring" />
            </div>
            <div>
              <FieldLabel dot="bg-accent-700" required>Publish Time</FieldLabel>
              <input
                type="time"
                value={publishTime}
                onChange={(e) => setPublishTime(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-separator-border rounded-2lg outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring"
              />
            </div>
            <div>
              <FieldLabel dot="bg-accent-700" required>Expiry Date</FieldLabel>
              <DateField value={expiryDate} onChange={setExpiryDate} className="w-full px-3 py-2 text-sm border border-separator-border rounded-2lg outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring" />
            </div>
            <div>
              <FieldLabel dot="bg-accent-700" required>Expiry Time</FieldLabel>
              <input
                type="time"
                value={expiryTime}
                onChange={(e) => setExpiryTime(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-separator-border rounded-2lg outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring"
              />
            </div>
          </div>
        </SectionCard>

        {/* 2. Image */}
        <SectionCard number={2} icon={ImageIcon} title="Image" dot="bg-accent-700">
          <FieldLabel dot="bg-accent-700">Announcement Image</FieldLabel>
          {imagePreview ? (
            <div className="relative inline-block mt-1">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={imagePreview} alt="Announcement" className="h-32 w-auto max-w-[16rem] object-contain rounded-lg border border-separator-border" />
              {imageUploading && (
                <div className="absolute inset-0 bg-black/40 flex items-center justify-center rounded-lg">
                  <RotaryLoader size="sm" />
                </div>
              )}
              <button
                type="button"
                onClick={removeImage}
                aria-label="Remove image"
                className="absolute top-1 right-1 p-1 rounded-full bg-black/50 text-white hover:bg-status-rose-background0"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          ) : (
            <div>
              <button
                type="button"
                onClick={() => imageInputRef.current?.click()}
                className="flex items-center gap-2 px-4 py-3 border-2 border-dashed border-separator-border rounded-lg hover:border-blue-300 transition-colors text-text-secondary"
              >
                <Upload className="h-4 w-4" />
                <span className="text-sm">Upload announcement image</span>
              </button>
              <p className="text-xs text-text-tertiary mt-1">JPG, JPEG, PNG, GIF, WEBP</p>
            </div>
          )}
          <input
            ref={imageInputRef}
            type="file"
            className="hidden"
            accept=".jpg,.jpeg,.png,.gif,.webp"
            onChange={(e) => { const f = e.target.files?.[0]; if (f) imageCrop.startCrop(f); e.target.value = ""; }}
          />
          {imageCrop.error && <p className="text-xs text-status-rose-text mt-1">{imageCrop.error}</p>}
        </SectionCard>

        {/* 3. Display & Notification Settings */}
        <SectionCard number={3} icon={Bell} title="Display & Notification Settings" dot="bg-accent-700">
          <div className="space-y-3">
            {/* "Display on Banner" hidden 2026-08-12 per request — kept for future use (value still saved). */}
            {false && (
            <label className="flex items-center gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={isDisplayOnBanner}
                onChange={(e) => setIsDisplayOnBanner(e.target.checked)}
                className="h-4 w-4 rounded border-border-button-default text-blue-600 focus:ring-blue-500"
              />
              <span className="text-sm font-medium text-text-primary">Display on Banner</span>
            </label>
            )}
            <label className="flex items-center gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={isSendEmail}
                onChange={(e) => setIsSendEmail(e.target.checked)}
                className="h-4 w-4 rounded border-border-button-default text-blue-600 focus:ring-blue-500"
              />
              <span className="text-sm font-medium text-text-primary">Notify members via Email</span>
              {isSendEmail && <RecipientBadge scope="club" clubId={clubId} reminderCount={reminders.length} />}
            </label>
            <label className="flex items-center gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={isRepeatNotification}
                onChange={(e) => {
                  setIsRepeatNotification(e.target.checked);
                  if (!e.target.checked) setReminders([]);
                }}
                className="h-4 w-4 rounded border-border-button-default text-blue-600 focus:ring-blue-500"
              />
              <span className="text-sm font-medium text-text-primary">Repeat Notification</span>
            </label>

            {isRepeatNotification && (
              <div className="space-y-3 pl-7 pt-1">
                {reminders.map((reminder) => (
                  <div key={reminder.id} className="flex flex-wrap items-center gap-2">
                    <DateField value={reminder.date} onChange={(v: string) => updateReminder(reminder.id, "date", v)} className="w-40 px-2 h-9 text-body-medium border border-border-button-default rounded-2lg outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring" />
                    <input
                      type="time"
                      value={reminder.time}
                      onChange={(e) => updateReminder(reminder.id, "time", e.target.value)}
                      className="w-32 px-2 h-9 text-body-medium border border-border-button-default rounded-2lg outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring"
                    />
                    <button
                      type="button"
                      onClick={() => removeReminder(reminder.id)}
                      className="inline-flex items-center justify-center w-8 h-8 rounded text-rose-500 hover:bg-status-rose-background"
                      aria-label="Remove reminder"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
                <button
                  type="button"
                  onClick={addReminder}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold px-4 h-10 rounded-full border border-separator-border text-text-primary hover:bg-background-secondary-default"
                >
                  <Plus className="h-3.5 w-3.5" /> Add Reminder
                </button>
              </div>
            )}
          </div>
        </SectionCard>
        </div>

        </div>

        <ImageCropDialog
          open={imageCrop.open}
          imageSrc={imageCrop.imageSrc}
          aspect={IMAGE_ASPECT}
          allowOrientation
          maxOutputWidth={IMAGE_MAX_WIDTH}
          title="Crop Announcement Image"
          saving={imageUploading}
          onCancel={imageCrop.cancel}
          onSave={handleCroppedImage}
        />
        <SuccessAlert
          open={showSuccessDialog}
          title="Saved"
          description={successMessage || "Announcement updated successfully."}
          onOk={() => { setShowSuccessDialog(false); setSuccessMessage(null); navigateAfterSave(); }}
        />
        <ErrorAlert open={!!errorMessage} title="Error" description={errorMessage || ""} onOk={() => setErrorMessage(null)} />
      </V2FormShell>
      </ClubAdminShell>
    </ProtectedRoute>
  );
}
