"use client";

import { FormHead, FormFoot, RecordLoading } from "../../../recordParts";


import { AgCard, AgSectionHead } from "@/components/ag/AgUi";
import { useState, useEffect, useRef } from "react";
import DateField from "@/components/DateField";
import { useParams } from "next/navigation";
import { useRouter } from "@/lib/curtainRouter";
import { getClub, getUpcomingEvent, updateUpcomingEvent, uploadUpcomingEventImage } from "@/services/api";
import { Button, Input, Label, Textarea } from "@/components/sa/SaUi";
import SuccessAlert from "@/components/SuccessAlert";
import ErrorAlert from "@/components/ErrorAlert";
import { Upload, X, FileText, Send, Bell, Plus, Trash2 } from "@/components/icons";
import RotaryLoader from "@/components/RotaryLoader";
import ProtectedRoute from "@/components/ProtectedRoute";
import RecipientBadge from "@/components/RecipientBadge";
import ImageCropDialog from "@/components/ImageCropDialog";
import { useImageCropUpload } from "@/hooks/useImageCropUpload";
import { TEXT_INPUT_REGEX } from "@/lib/textInput";

// The attached image is shown as a landscape poster on the detail view and is
// pushed out with email notifications — locked to 4:3 at 1200×900.
const IMAGE_ASPECT = 4 / 3;
const IMAGE_MAX_WIDTH = 1200;

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000";

function Req({ children, hint }: { children: React.ReactNode; hint?: string }) {
  return (
    <Label className="text-sm font-semibold text-text-primary">
      {children}<span className="text-text-error-primary ml-0.5">*</span>
      {hint && <span className="text-text-tertiary font-normal ml-1">{hint}</span>}
    </Label>
  );
}

function OptLabel({ children }: { children: React.ReactNode }) {
  return (
    <Label className="text-sm font-semibold text-text-primary">{children}</Label>
  );
}

function Section({ title, children }: { icon?: React.ElementType; title: string; children: React.ReactNode; number?: number }) {
  return (
    <AgCard>
      <AgSectionHead title={title} />
      {children}
    </AgCard>
  );
}

type ReminderItem = {
  id: string;
  date: string;
  time: string;
};

export default function UpcomingEventEditPage() {
  const params = useParams();
  const router = useRouter();
  const clubId = Number(params.id);
  const eventId = Number(params.eventId);

  const [clubName, setClubName] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [imagePath, setImagePath] = useState<string | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [imageUploading, setImageUploading] = useState(false);
  const [eventDate, setEventDate] = useState("");
  const [publishDate, setPublishDate] = useState("");
  const [expiryDate, setExpiryDate] = useState("");
  const [eventVenue, setEventVenue] = useState("");
  const [registrationLink, setRegistrationLink] = useState("");
  const [isSendEmail, setIsSendEmail] = useState(false);
  const [isRepeatNotification, setIsRepeatNotification] = useState(false);
  const [reminders, setReminders] = useState<ReminderItem[]>([]);

  // Track original dates to allow existing past dates
  const [originalEventDate, setOriginalEventDate] = useState("");
  const [originalPublishDate, setOriginalPublishDate] = useState("");
  const [originalExpiryDate, setOriginalExpiryDate] = useState("");

  const imageInputRef = useRef<HTMLInputElement>(null);
  const imageCrop = useImageCropUpload();

  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const now = new Date();
  const todayMin = `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}T${String(now.getHours()).padStart(2,'0')}:${String(now.getMinutes()).padStart(2,'0')}`;
  const formatForInput = (dt: string) => {
    if (!dt) return "";
    const d = new Date(dt);
    if (isNaN(d.getTime())) return "";
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  };

  useEffect(() => {
    async function init() {
      try {
        const [club, evt] = await Promise.all([
          getClub(clubId),
          getUpcomingEvent(clubId, eventId),
        ]);
        setClubName(club.clubName);

        setTitle(evt.title || "");
        setDescription(evt.description || "");
        setImagePath(evt.imagePath || null);
        if (evt.imagePath) {
          setImagePreview(`${API_URL}${evt.imagePath}`);
        }

        const ed = formatForInput(evt.eventDate || "");
        const pd = formatForInput(evt.publishDate || "");
        const xd = formatForInput(evt.expiryDate || "");
        setEventDate(ed);
        setPublishDate(pd);
        setExpiryDate(xd);
        setOriginalEventDate(ed);
        setOriginalPublishDate(pd);
        setOriginalExpiryDate(xd);

        setEventVenue(evt.eventVenue || "");
        setRegistrationLink(evt.registrationLink || "");
        setIsSendEmail(evt.isSendEmail ?? false);
        setIsRepeatNotification(evt.isRepeatNotification);

        if (evt.reminders && evt.reminders.length > 0) {
          setReminders(evt.reminders.map(r => {
            const dt = new Date(r.reminderDateTime);
            const pad = (n: number) => String(n).padStart(2, "0");
            return {
              id: String(r.id),
              date: `${dt.getFullYear()}-${pad(dt.getMonth()+1)}-${pad(dt.getDate())}`,
              time: `${pad(dt.getHours())}:${pad(dt.getMinutes())}`,
            };
          }));
        }
      } catch (err: any) {
        setErrorMessage(err?.response?.data?.message || err?.response?.data || "Failed to load event.");
      } finally {
        setLoading(false);
      }
    }
    init();
  }, [clubId, eventId]);

  const handleTitleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    if (TEXT_INPUT_REGEX.test(val)) {
      setTitle(val);
    }
  };

  const handleDescriptionChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const val = e.target.value;
    if (TEXT_INPUT_REGEX.test(val)) {
      setDescription(val);
    }
  };

  const handleCroppedImage = async (blob: Blob) => {
    const file = new File([blob], `event-${Date.now()}.png`, { type: "image/png" });
    setImagePreview(URL.createObjectURL(file));
    setImageUploading(true);
    try {
      const result = await uploadUpcomingEventImage(clubId, file);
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
    setReminders(prev => [...prev, { id: Math.random().toString(36).substring(7), date: "", time: "" }]);
  };

  const updateReminder = (id: string, field: "date" | "time", value: string) => {
    setReminders(prev => prev.map(r => r.id === id ? { ...r, [field]: value } : r));
  };

  const removeReminder = (id: string) => {
    setReminders(prev => prev.filter(r => r.id !== id));
  };

  const handleSave = async () => {
    if (!title.trim()) { setErrorMessage("Title is required."); return; }
    if (title.trim().length > 50) { setErrorMessage("Title must be 50 characters or less."); return; }
    if (!eventDate) { setErrorMessage("Event Date is required."); return; }
    // Only validate past date if the date was changed from original
    if (eventDate !== originalEventDate && new Date(eventDate) < new Date()) {
      setErrorMessage("Event Date cannot be in the past."); return;
    }
    if (!publishDate) { setErrorMessage("Publish Date is required."); return; }
    if (publishDate !== originalPublishDate && new Date(publishDate) < new Date()) {
      setErrorMessage("Publish Date cannot be in the past."); return;
    }
    if (new Date(publishDate) > new Date(eventDate)) { setErrorMessage("Publish Date must be on or before Event Date."); return; }
    if (!expiryDate) { setErrorMessage("Expiry Date is required."); return; }
    if (expiryDate !== originalExpiryDate && new Date(expiryDate) < new Date()) {
      setErrorMessage("Expiry Date cannot be in the past."); return;
    }
    if (new Date(expiryDate) < new Date(eventDate)) { setErrorMessage("Expiry Date must be on or after Event Date."); return; }
    if (new Date(expiryDate) < new Date(publishDate)) { setErrorMessage("Expiry Date must be on or after Publish Date."); return; }
    if (imageUploading) { setErrorMessage("Please wait for image to finish uploading."); return; }

    // Validate reminder date/time must be after publish date and before event date
    if (isRepeatNotification && reminders.length > 0) {
      const publishDateTime = new Date(publishDate);
      const eventDateTime = new Date(eventDate);
      for (const r of reminders) {
        if (r.date && r.time) {
          const reminderDT = new Date(`${r.date}T${r.time}:00`);
          if (reminderDT <= publishDateTime) {
            setErrorMessage("Repeat Notification date and time must be after the Publish Date.");
            return;
          }
          if (reminderDT >= eventDateTime) {
            setErrorMessage("Repeat Notification date and time must be before the Event Date.");
            return;
          }
        }
      }
    }

    const reminderStrings: string[] | null = isRepeatNotification && reminders.length > 0
      ? reminders.filter(r => r.date && r.time).map(r => `${r.date}T${r.time}:00`)
      : null;

    setSaving(true);
    try {
      await updateUpcomingEvent(clubId, eventId, {
        title: title.trim(),
        description: description.trim() || null,
        imagePath,
        eventDate,
        publishDate,
        expiryDate,
        eventVenue: eventVenue.trim() || null,
        registrationLink: registrationLink.trim() || null,
        isSendEmail,
        isRepeatNotification,
        reminders: reminderStrings,
      });
      setSuccessMessage("Event updated successfully.");
      setTimeout(() => router.push(`/clubs/${clubId}/upcoming-events`), 2000);
    } catch (err: any) {
      setErrorMessage(err?.response?.data?.message || err?.response?.data || "Failed to update event.");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <ProtectedRoute>
        <RecordLoading />
      </ProtectedRoute>
    );
  }

  return (
    <ProtectedRoute>
      <div className="mx-auto flex max-w-4xl flex-col gap-5 pb-10">
        <FormHead back={`/clubs/${clubId}/upcoming-events`} title={"Edit Event"} lead={<>{clubName}</>} />
        {/* 1. Event Details */}
        <Section icon={FileText} title="Event Details" number={1}>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="flex flex-col gap-1.5 sm:col-span-2">
              <Req hint="(max 50 chars)">Title</Req>
              <Input value={title} onChange={handleTitleChange} placeholder="Event title" maxLength={50} />
              <p className="text-xs text-text-tertiary text-right">{title.length}/50</p>
            </div>
            <div className="flex flex-col gap-1.5 sm:col-span-2">
              <OptLabel>Description <span className="text-text-tertiary font-normal text-xs">(max 450 chars)</span></OptLabel>
              <Textarea value={description} onChange={handleDescriptionChange} placeholder="Describe the event..." rows={4} maxLength={450} />
              <p className="text-xs text-text-tertiary text-right">{description.length}/450</p>
            </div>
            <div className="flex flex-col gap-1.5 sm:col-span-2">
              <OptLabel>Image</OptLabel>
              {imagePreview ? (
                <div className="relative inline-block">
                  <img src={imagePreview} alt="Event" className="h-32 w-auto max-w-[16rem] object-contain rounded-lg border" />
                  {imageUploading && (
                    <div className="absolute inset-0 bg-black/40 flex items-center justify-center rounded-lg">
                      <RotaryLoader size="sm" />
                    </div>
                  )}
                  <button aria-label="Remove image" onClick={removeImage} className="absolute top-1 right-1 p-1 rounded-full bg-black/50 text-white hover:bg-text-destructive">
                    <X className="h-3 w-3" />
                  </button>
                </div>
              ) : (
                <div>
                  <button
                    onClick={() => imageInputRef.current?.click()}
                    className="flex items-center gap-2 px-4 py-3 border-2 border-dashed rounded-lg hover:border-primary/40 transition-colors text-text-tertiary"
                  >
                    <Upload className="h-4 w-4" />
                    <span className="text-sm">Upload event image</span>
                  </button>
                  <p className="text-xs text-text-tertiary mt-1.5">Allowed: JPG, JPEG, PNG, GIF, WEBP</p>
                </div>
              )}
              <input ref={imageInputRef} type="file" className="hidden" accept=".jpg,.jpeg,.png,.gif,.webp" onChange={(e) => { const f = e.target.files?.[0]; if (f) imageCrop.startCrop(f); e.target.value = ""; }} />
              {imageCrop.error && <p className="text-xs text-text-error-primary mt-1">{imageCrop.error}</p>}
            </div>
            <div className="flex flex-col gap-1.5">
              <Req>Event Date</Req>
              <Input type="datetime-local" value={eventDate} onChange={(e) => setEventDate(e.target.value)} />
            </div>
            <div className="flex flex-col gap-1.5">
              <Req>Publish Date</Req>
              <Input type="datetime-local" value={publishDate} onChange={(e) => setPublishDate(e.target.value)} />
            </div>
            <div className="flex flex-col gap-1.5">
              <Req>Expiry Date</Req>
              <Input type="datetime-local" value={expiryDate} onChange={(e) => setExpiryDate(e.target.value)} />
            </div>
            <div className="flex flex-col gap-1.5">
              <OptLabel>Event Venue <span className="text-text-tertiary font-normal text-xs">(max 70 chars)</span></OptLabel>
              <Input value={eventVenue} onChange={(e) => setEventVenue(e.target.value)} maxLength={70} placeholder="Venue name or address" />
              <p className="text-xs text-text-tertiary text-right mt-0.5">{eventVenue.length}/70</p>
            </div>
            <div className="flex flex-col gap-1.5 sm:col-span-2">
              <OptLabel>Registration Link</OptLabel>
              <Input value={registrationLink} onChange={(e) => setRegistrationLink(e.target.value)} placeholder="https://www.google.com/" />
            </div>
          </div>
        </Section>

        {/* 2. Notification Settings */}
        <Section icon={Bell} title="Notification Settings" number={2}>
          <div className="space-y-4">
            <label className="flex items-center gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={isSendEmail}
                onChange={(e) => setIsSendEmail(e.target.checked)}
                className="size-4 shrink-0 cursor-pointer rounded accent-button-primary"
              />
              <span className="text-body-medium text-text-primary">Notify members via Email</span>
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
                className="size-4 shrink-0 cursor-pointer rounded accent-button-primary"
              />
              <span className="text-body-medium text-text-primary">Do you want to Repeat Notification?</span>
            </label>

            {isRepeatNotification && (
              <div className="flex flex-col gap-3 rounded-2lg border border-separator-border p-4 sm:ms-7">
                {reminders.map((reminder, ri) => (
                  <div key={reminder.id} className="flex flex-wrap items-center gap-3 border-b border-separator-border pb-3">
                    <span className="w-full text-body-medium tabular-nums text-text-secondary sm:w-24">Reminder {ri + 1}</span>
                    <DateField value={reminder.date} onChange={(v: string) => updateReminder(reminder.id, "date", v)} className="min-w-0 flex-1" />
                    <Input
                      type="time"
                      value={reminder.time}
                      onChange={(e) => updateReminder(reminder.id, "time", e.target.value)}
                      className="w-32"
                    />
                    <Button aria-label="Remove reminder" variant="ghost" size="icon" className="h-8 w-8 text-text-error-primary hover:text-text-error-primary" onClick={() => removeReminder(reminder.id)}>
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                ))}
                <Button variant="outline" size="sm" onClick={addReminder}>
                  <Plus className="mr-2 h-4 w-4" />Add Reminder
                </Button>
              </div>
            )}
          </div>
        </Section>

        {/* Save Button */}
        <FormFoot cancel={`/clubs/${clubId}/upcoming-events`}>
          <Button onClick={handleSave} disabled={saving} size="lg">
            {saving ? <RotaryLoader size="sm" /> : <><Send className="mr-2 h-4 w-4" />Update Event</>}
          </Button>
        </FormFoot>

        <ImageCropDialog
          open={imageCrop.open}
          imageSrc={imageCrop.imageSrc}
          aspect={IMAGE_ASPECT}
          allowOrientation
          maxOutputWidth={IMAGE_MAX_WIDTH}
          title="Crop Event Image"
          saving={imageUploading}
          onCancel={imageCrop.cancel}
          onSave={handleCroppedImage}
        />
        <SuccessAlert open={!!successMessage} title="Success" description={successMessage || ""} onOk={() => router.push(`/clubs/${clubId}/upcoming-events`)} />
        <ErrorAlert open={!!errorMessage} title="Error" description={errorMessage || ""} onOk={() => setErrorMessage(null)} />
      </div>
    </ProtectedRoute>
  );
}
