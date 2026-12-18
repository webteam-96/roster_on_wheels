"use client";

import { FormHead, FormFoot, RecordLoading } from "../../../recordParts";


import { AgCard, AgSectionHead } from "@/components/ag/AgUi";
import { useState, useEffect, useRef } from "react";
import DateField from "@/components/DateField";
import { useParams, useSearchParams } from "next/navigation";
import { useRouter } from "@/lib/curtainRouter";
import { getClub, getNewsletter, updateNewsletter, uploadNewsletterFile } from "@/services/api";
import { documentUploadHint, validateDocumentFile, describeUploadError, PDF_ONLY_EXTENSIONS } from "@/lib/uploadValidate";
import { Button, Input, Label } from "@/components/sa/SaUi";
import SuccessAlert from "@/components/SuccessAlert";
import ErrorAlert from "@/components/ErrorAlert";
import { Upload, X, FileText, Send, Bell, Link2, FileUp } from "@/components/icons";
import RotaryLoader from "@/components/RotaryLoader";
import ProtectedRoute from "@/components/ProtectedRoute";
import RecipientBadge from "@/components/RecipientBadge";
import { toLocalDateParts } from "@/lib/dateUtils";
import { TEXT_INPUT_REGEX } from "@/lib/textInput";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000";

function Req({ children, hint }: { children: React.ReactNode; hint?: string }) {
  return (
    <Label className="text-sm font-semibold text-text-primary">
      {children}<span className="text-text-error-primary ml-0.5">*</span>
      {hint && <span className="text-text-tertiary font-normal ml-1">{hint}</span>}
    </Label>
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

export default function NewsletterEditPage() {
  const params = useParams();
  const router = useRouter();
  const searchParams = useSearchParams();
  const clubId = Number(params.id);
  const newsletterId = Number(params.newsletterId);
  const from = searchParams.get("from");
  const fromParam = from ? `?from=${from}` : "";
  const listUrl = `/clubs/${clubId}/newsletters${fromParam}`;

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

  // Track original dates to allow existing past dates
  const [originalPublishDateTime, setOriginalPublishDateTime] = useState("");
  const [originalExpiryDateTime, setOriginalExpiryDateTime] = useState("");

  const fileInputRef = useRef<HTMLInputElement>(null);

  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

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
          // Extract filename from path
          const parts = nl.filePath.split("/");
          setFileName(parts[parts.length - 1]);
        }
        setIsSendEmail(nl.isSendEmail ?? false);

        // Split publishDateTime into date and time parts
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
      } catch (err: any) {
        setErrorMessage(err?.response?.data?.message || err?.response?.data || "Failed to load newsletter.");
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
        // Expiry kept for backend compatibility — UI no longer captures it; pass publish time as fallback
        expiryDateTime: "2099-12-31T23:59:00", // no expiry — UI doesn't capture one; matches mobile's never-expires sentinel
        attachmentType,
        linkUrl: attachmentType === "link" ? linkUrl.trim() : null,
        filePath: attachmentType === "file" ? filePath : null,
        isSendEmail,
      });
      setSuccessMessage("Newsletter updated successfully.");
      setTimeout(() => router.push(listUrl), 2000);
    } catch (err: any) {
      setErrorMessage(err?.response?.data?.message || err?.response?.data || "Failed to update newsletter.");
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
        <FormHead back={listUrl} title={"Edit Newsletter"} lead={<>{clubName}</>} />
        {/* 1. Newsletter Details */}
        <Section icon={FileText} title="Newsletter Details" number={1}>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="flex flex-col gap-1.5 sm:col-span-2">
              <Req hint="(max 50 chars)">Title</Req>
              <Input value={title} onChange={handleTitleChange} placeholder="Newsletter title" maxLength={50} />
              <p className="text-xs text-text-tertiary text-right">{title.length}/50</p>
            </div>
            <div className="flex flex-col gap-1.5">
              <Req>Publish Date</Req>
              <DateField value={publishDate} onChange={setPublishDate} />
            </div>
            <div className="flex flex-col gap-1.5">
              <Req>Publish Time</Req>
              <Input type="time" value={publishTime} onChange={(e) => setPublishTime(e.target.value)} />
            </div>
          </div>
        </Section>

        {/* 2. Attachment */}
        <Section icon={Link2} title="Attachment" number={2}>
          <div className="space-y-4">
            <div className="flex gap-6">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="radio"
                  name="attachmentType"
                  checked={attachmentType === "link"}
                  onChange={() => { setAttachmentType("link"); setFilePath(null); setFileName(null); }}
                  className="h-4 w-4 text-primary focus:ring-primary"
                />
                <span className="text-sm font-medium">Save Link</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="radio"
                  name="attachmentType"
                  checked={attachmentType === "file"}
                  onChange={() => { setAttachmentType("file"); setLinkUrl(""); }}
                  className="h-4 w-4 text-primary focus:ring-primary"
                />
                <span className="text-sm font-medium">Attach File (PDF)</span>
              </label>
            </div>

            {attachmentType === "link" && (
              <div className="flex flex-col gap-1.5">
                <Req>Link URL</Req>
                <Input
                  value={linkUrl}
                  onChange={(e) => setLinkUrl(e.target.value)}
                  placeholder="https://example.com"
                  type="url"
                />
              </div>
            )}

            {attachmentType === "file" && (
              <div className="space-y-2">
                <Req>PDF File</Req>
                {fileName ? (
                  <div className="flex items-center gap-3 p-3 rounded-lg border bg-background-tertiary-default">
                    <FileUp className="h-5 w-5 text-primary shrink-0" />
                    <span className="text-sm font-medium flex-1 truncate">{fileName}</span>
                    {fileUploading && <RotaryLoader size="sm" />}
                    <button aria-label="Remove file" onClick={removeFile} className="p-1 rounded-full hover:bg-destructive/10 text-text-error-primary">
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                ) : (
                  <div>
                    <button
                      onClick={() => fileInputRef.current?.click()}
                      className="flex items-center gap-2 px-4 py-3 border-2 border-dashed rounded-lg hover:border-primary/40 transition-colors text-text-tertiary"
                    >
                      <Upload className="h-4 w-4" />
                      <span className="text-sm">Upload PDF file</span>
                    </button>
                    <p className="text-xs text-text-tertiary mt-1.5">{documentUploadHint(PDF_ONLY_EXTENSIONS)}</p>
                  </div>
                )}
                <input ref={fileInputRef} type="file" className="hidden" accept=".pdf" onChange={handleFileSelect} />
              </div>
            )}
          </div>
        </Section>

        {/* 3. Notification Settings */}
        <Section icon={Bell} title="Notification Settings" number={3}>
          <div className="space-y-4">
            <label className="flex items-center gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={isSendEmail}
                onChange={(e) => setIsSendEmail(e.target.checked)}
                className="size-4 shrink-0 cursor-pointer rounded accent-button-primary"
              />
              <span className="text-sm font-medium">Notify members via Email</span>
              {isSendEmail && <RecipientBadge scope="club" clubId={clubId} />}
            </label>
          </div>
        </Section>

        {/* Save Button */}
        <FormFoot cancel={listUrl}>
          <Button onClick={handleSave} disabled={saving} size="lg">
            {saving ? <RotaryLoader size="sm" /> : <><Send className="mr-2 h-4 w-4" />Update Newsletter</>}
          </Button>
        </FormFoot>

        <SuccessAlert open={!!successMessage} title="Success" description={successMessage || ""} onOk={() => router.push(listUrl)} />
        <ErrorAlert open={!!errorMessage} title="Error" description={errorMessage || ""} onOk={() => setErrorMessage(null)} />
      </div>
    </ProtectedRoute>
  );
}
