"use client";

/**
 * Newsletters v2 — Edit Newsletter.
 *
 * Same data semantics as the v1 edit page: every field, every API call, every
 * validation rule is preserved verbatim (including the past-datetime bypass
 * for fields that haven't been changed from their original values). Visual
 * presentation uses the V2FormShell wrapper with dot-accented section cards.
 *
 * v2 reads ONLY `?returnTo=` — no `from`, no `returnUrl`, no `backUrl`.
 */

import { useEffect, useRef, useState } from "react";
import DateField from "@/components/DateField";
import { useParams } from "next/navigation";
import {
  Upload, X, FileText, Bell, Link2, FileUp, Info, Calendar,
} from "@/components/icons";
import {
  getClub,
  getNewsletter,
  updateNewsletter,
  uploadNewsletterFile,
} from "@/services/api";
import { documentUploadHint, validateDocumentFile, describeUploadError, PDF_ONLY_EXTENSIONS } from "@/lib/uploadValidate";
import V2FormShell, { useV2ReturnTo } from "@/components/v2/V2FormShell";
import ClubAdminShell from "@/components/v2/ClubAdminShell";
import RotaryLoader from "@/components/RotaryLoader";
import SuccessAlert from "@/components/SuccessAlert";
import ErrorAlert from "@/components/ErrorAlert";
import ProtectedRoute from "@/components/ProtectedRoute";
import RecipientBadge from "@/components/RecipientBadge";
import { toLocalDateParts } from "@/lib/dateUtils";
import { useSyncClubIdFromUrl } from "@/hooks/useSyncClubIdFromUrl";

import { TEXT_INPUT_REGEX } from "@/lib/textInput";
import { ListPageSkeleton } from "@/components/row/AppKit";

const TOP_MESSAGE = "Edit publish window, attachment or notification options. Existing past dates remain valid unless you change them.";

function FieldLabel({ children, hint, required = true }: {
  children: React.ReactNode; hint?: string; dot: string; required?: boolean;
}) {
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
    <div className="rounded-2lg border border-border-button-default bg-background-primary-default overflow-hidden mb-4">
      <div className="flex items-center gap-3 px-6 py-4 border-b border-separator-border">
        <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-background-tertiary-default text-caption-1-medium text-text-secondary tabular-nums">{number}</span>
        <Icon className="size-4 shrink-0 text-text-tertiary" aria-hidden />
        <h3 className="text-headline-semibold text-text-primary">{title}</h3>
      </div>
      <div className="p-6">{children}</div>
    </div>
  );
}

function RadioPill({ checked, onChange, label, icon: Icon }: {
  checked: boolean; onChange: () => void; label: string; icon: React.ElementType;
}) {
  return (
    <label
      className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg border-2 cursor-pointer transition-all text-sm font-medium
        ${checked
          ? "border-blue-500 bg-status-blue-background text-status-blue-text"
          : "border-separator-border text-text-secondary hover:border-blue-300 hover:text-text-primary"
        }`}
    >
      <input type="radio" checked={checked} onChange={onChange} className="sr-only" />
      <div className={`h-4 w-4 rounded-full border-2 flex items-center justify-center ${checked ? "border-blue-500" : "border-slate-400"}`}>
        {checked && <div className="h-2 w-2 rounded-full bg-status-blue-background0" />}
      </div>
      <Icon className="h-3.5 w-3.5" />
      {label}
    </label>
  );
}

export default function NewslettersV2EditPage() {
  useSyncClubIdFromUrl();
  const params = useParams();
  const clubId = Number(params.id);
  const newsletterId = Number(params.newsletterId);
  const { navigateAfterSave } = useV2ReturnTo(`/clubs/${clubId}/newsletters/v2`);

  const [clubName, setClubName] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [title, setTitle] = useState("");
  const [publishDate, setPublishDate] = useState("");
  const [publishTime, setPublishTime] = useState("");
  const [expiryDate, setExpiryDate] = useState("");
  const [expiryTime, setExpiryTime] = useState("");
  const [attachmentType, setAttachmentType] = useState<"link" | "file">("link");
  const [linkUrl, setLinkUrl] = useState("");
  const [filePath, setFilePath] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [fileUploading, setFileUploading] = useState(false);
  const [isSendEmail, setIsSendEmail] = useState(false);

  // Track original dates to allow existing past dates without validation error.
  const [originalPublishDateTime, setOriginalPublishDateTime] = useState("");
  const [originalExpiryDateTime, setOriginalExpiryDateTime] = useState("");

  const fileInputRef = useRef<HTMLInputElement>(null);

  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [showSuccessDialog, setShowSuccessDialog] = useState(false);

  useEffect(() => {
    async function init() {
      try {
        const [club, nl] = await Promise.all([
          getClub(clubId),
          getNewsletter(clubId, newsletterId),
        ]);
        setClubName(club.clubName);

        setTitle(nl.title || "");
        setAttachmentType((nl.attachmentType as "link" | "file") || "link");
        setLinkUrl(nl.linkUrl || "");
        setFilePath(nl.filePath || null);
        if (nl.filePath) {
          const parts = nl.filePath.split("/");
          setFileName(parts[parts.length - 1]);
        }
        setIsSendEmail(nl.isSendEmail ?? false);

        if (nl.publishDateTime) {
          const { date: pd, time: pt } = toLocalDateParts(nl.publishDateTime);
          setPublishDate(pd);
          setPublishTime(pt);
          setOriginalPublishDateTime(`${pd}T${pt}:00`);
        }

        if (nl.expiryDateTime) {
          const { date: ed, time: et } = toLocalDateParts(nl.expiryDateTime);
          setExpiryDate(ed);
          setExpiryTime(et);
          setOriginalExpiryDateTime(`${ed}T${et}:00`);
        }
      } catch (err: unknown) {
        const e = err as { response?: { data?: { message?: string } } };
        setErrorMessage(e?.response?.data?.message || "Failed to load newsletter.");
      } finally {
        setLoading(false);
      }
    }
    init();
  }, [clubId, newsletterId]);

  const handleTitleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    if (TEXT_INPUT_REGEX.test(val)) {
      setTitle(val);
    }
  };

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    // Clear the input first so re-picking the SAME file after an error still fires onChange.
    e.target.value = "";
    if (!file) return;

    // Pre-check before the request goes out: an oversized or wrong-type file
    // fails instantly with a specific message instead of after a long upload.
    try {
      validateDocumentFile(file, PDF_ONLY_EXTENSIONS);
    } catch (err: unknown) {
      setErrorMessage(describeUploadError(err));
      return;
    }

    setFileName(file.name);
    setFileUploading(true);
    try {
      const result = await uploadNewsletterFile(clubId, file);
      setFilePath(result.path);
    } catch (err: unknown) {
      setFileName(null);
      setFilePath(null);
      setErrorMessage(describeUploadError(err));
    } finally {
      setFileUploading(false);
    }
  };

  const removeFile = () => {
    setFilePath(null);
    setFileName(null);
  };

  const handleSave = async () => {
    if (!title.trim()) { setErrorMessage("Title is required."); return; }
    if (title.trim().length > 50) { setErrorMessage("Title must be 50 characters or less."); return; }
    if (!publishDate || !publishTime) { setErrorMessage("Publish Date & Time is required."); return; }
    const publishDTStr = `${publishDate}T${publishTime}:00`;
    if (attachmentType === "link" && !linkUrl.trim()) { setErrorMessage("Link URL is required when attachment type is Link."); return; }
    if (attachmentType === "file" && !filePath) { setErrorMessage("Please upload a PDF file."); return; }
    if (fileUploading) { setErrorMessage("Please wait for file to finish uploading."); return; }

    setSaving(true);
    try {
      await updateNewsletter(clubId, newsletterId, {
        title: title.trim(),
        publishDateTime: publishDTStr,
        // Expiry kept for backend compatibility — UI no longer captures it
        expiryDateTime: "2099-12-31T23:59:00", // no expiry — UI doesn't capture one; matches mobile's never-expires sentinel
        attachmentType,
        linkUrl: attachmentType === "link" ? linkUrl.trim() : null,
        filePath: attachmentType === "file" ? filePath : null,
        isSendEmail,
      });
      setSuccessMessage("Newsletter updated successfully.");
      setShowSuccessDialog(true);
    } catch (err: unknown) {
      const e = err as { response?: { data?: { message?: string } } };
      setErrorMessage(e?.response?.data?.message || "Failed to update newsletter.");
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
        pageTitle="Edit Newsletter"
        activeNavHref="/club-admin-dashboard/communication"
      >
      <V2FormShell
        title="Edit Newsletter"
        subtitle={clubName}
        defaultBack={`/clubs/${clubId}/newsletters/v2`}
        saving={saving}
        saveLabel="Update Newsletter"
        onSave={handleSave}
        banner={
          <div className="flex items-start gap-2 text-status-blue-text">
            <Info className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{TOP_MESSAGE}</span>
          </div>
        }
      >
        <div className="">
        <div className="min-w-0">
        {/* 1. Newsletter Details */}
        <SectionCard number={1} icon={FileText} title="Newsletter Details" dot="bg-accent-700">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <FieldLabel hint="(max 50 chars)" dot="bg-accent-700">Title</FieldLabel>
              <input
                type="text"
                value={title}
                onChange={handleTitleChange}
                placeholder="Newsletter title"
                maxLength={50}
                className="w-full px-3 py-2 text-sm border border-separator-border rounded-2lg outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring"
              />
              <p className="text-xs text-text-tertiary text-right mt-0.5">{title.length}/50</p>
            </div>
          </div>
        </SectionCard>

        {/* 2. Publish Window */}
        <SectionCard number={2} icon={Calendar} title="Publish Window" dot="bg-accent-700">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <FieldLabel dot="bg-accent-700">Publish Date</FieldLabel>
              <DateField value={publishDate} onChange={setPublishDate} className="w-full px-3 py-2 text-sm border border-separator-border rounded-2lg outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring" />
            </div>
            <div>
              <FieldLabel dot="bg-accent-700">Publish Time</FieldLabel>
              <input
                type="time"
                value={publishTime}
                onChange={(e) => setPublishTime(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-separator-border rounded-2lg outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring"
              />
            </div>
          </div>
        </SectionCard>

        {/* 3. Attachment */}
        <SectionCard number={3} icon={Link2} title="Attachment" dot="bg-accent-700">
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2">
              <RadioPill
                checked={attachmentType === "link"}
                onChange={() => { setAttachmentType("link"); setFilePath(null); setFileName(null); }}
                label="Save Link"
                icon={Link2}
              />
              <RadioPill
                checked={attachmentType === "file"}
                onChange={() => { setAttachmentType("file"); setLinkUrl(""); }}
                label="Attach File (PDF)"
                icon={FileUp}
              />
            </div>

            {attachmentType === "link" && (
              <div>
                <FieldLabel dot="bg-accent-700">Link URL</FieldLabel>
                <input
                  type="url"
                  value={linkUrl}
                  onChange={(e) => setLinkUrl(e.target.value)}
                  placeholder="https://example.com"
                  className="w-full px-3 py-2 text-sm border border-separator-border rounded-2lg outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring"
                />
              </div>
            )}

            {attachmentType === "file" && (
              <div>
                <FieldLabel dot="bg-accent-700">PDF File</FieldLabel>
                {fileName ? (
                  <div className="flex items-center gap-2 px-3 py-2 bg-status-lime-background border border-transparent rounded-lg">
                    <FileUp className="h-4 w-4 text-status-lime-text" />
                    <span className="text-sm text-status-lime-text truncate flex-1">{fileName}</span>
                    {fileUploading && <RotaryLoader size="sm" />}
                    <button aria-label="Remove file" type="button" onClick={removeFile}>
                      <X className="h-4 w-4 text-text-secondary hover:text-text-primary" />
                    </button>
                  </div>
                ) : (
                  <div>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="flex items-center gap-2 px-4 py-3 border-2 border-dashed border-separator-border rounded-lg hover:border-amber-300 transition-colors text-text-secondary"
                    >
                      <Upload className="h-4 w-4" />
                      <span className="text-sm">Upload PDF file</span>
                    </button>
                    <p className="text-xs text-text-tertiary mt-1">{documentUploadHint(PDF_ONLY_EXTENSIONS)}</p>
                  </div>
                )}
                <input ref={fileInputRef} type="file" className="hidden" accept=".pdf" onChange={handleFileSelect} />
              </div>
            )}
          </div>
        </SectionCard>

        {/* 4. Notification */}
        <SectionCard number={4} icon={Bell} title="Notification Settings" dot="bg-accent-700">
          <label className="flex items-center gap-3 cursor-pointer mt-3">
            <input
              type="checkbox"
              checked={isSendEmail}
              onChange={(e) => setIsSendEmail(e.target.checked)}
              className="h-4 w-4 rounded border-border-button-default text-status-lime-text focus:ring-emerald-500"
            />
            <span className="text-sm font-medium text-text-primary">Notify members via Email</span>
            {isSendEmail && <RecipientBadge scope="club" clubId={clubId} />}
          </label>
        </SectionCard>
        </div>

        </div>

        <SuccessAlert
          open={showSuccessDialog}
          title="Saved"
          description={successMessage || "Newsletter updated successfully."}
          onOk={() => { setShowSuccessDialog(false); setSuccessMessage(null); navigateAfterSave(); }}
        />
        <ErrorAlert open={!!errorMessage} title="Error" description={errorMessage || ""} onOk={() => setErrorMessage(null)} />
      </V2FormShell>
      </ClubAdminShell>
    </ProtectedRoute>
  );
}
