"use client";

import { useState, useEffect, useRef } from "react";
import DateField from "@/components/DateField";
import { useParams } from "next/navigation";
import { useRouter } from "@/lib/curtainRouter";
import { getDistrict, getDistrictNewsletter, updateDistrictNewsletter, uploadDistrictNewsletterFile } from "@/services/api";
import { documentUploadHint, validateDocumentFile, describeUploadError, PDF_ONLY_EXTENSIONS } from "@/lib/uploadValidate";
import { Button } from "@/components/sa/SaUi";
import { Input } from "@/components/sa/SaUi";
import SuccessAlert from "@/components/SuccessAlert";
import ErrorAlert from "@/components/ErrorAlert";
import { Upload, X, FileText, Send, Bell, Link2, FileUp } from "@/components/icons";
import RotaryLoader from "@/components/RotaryLoader";
import Link from "next/link";
import ProtectedRoute from "@/components/ProtectedRoute";
import RecipientBadge from "@/components/RecipientBadge";
import { toLocalDateParts } from "@/lib/dateUtils";
import { TEXT_INPUT_REGEX } from "@/lib/textInput";
import { PageHead } from "@/app/districts/agAdminParts";
import { Req, Section, agCheck } from "@/app/districts/[id]/agFormParts";
import { ListPageSkeleton } from "@/components/row/AppKit";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000";

export default function DistrictNewsletterEditPage() {
  const params = useParams();
  const router = useRouter();
  const districtId = Number(params.id);
  const newsletterId = Number(params.newsletterId);
  const listUrl = `/districts/${districtId}/newsletters`;

  const [districtName, setDistrictName] = useState("");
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

  const [originalPublishDateTime, setOriginalPublishDateTime] = useState("");
  const [originalExpiryDateTime, setOriginalExpiryDateTime] = useState("");

  const fileInputRef = useRef<HTMLInputElement>(null);

  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    async function init() {
      try {
        const [district, nl] = await Promise.all([
          getDistrict(districtId),
          getDistrictNewsletter(districtId, newsletterId),
        ]);
        setDistrictName(`District ${district.districtNumber}`);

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
      } catch (err: any) {
        setErrorMessage(err?.response?.data?.message || err?.response?.data || "Failed to load newsletter.");
      } finally {
        setLoading(false);
      }
    }
    init();
  }, [districtId, newsletterId]);

  const handleTitleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    if (TEXT_INPUT_REGEX.test(val)) setTitle(val);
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
      const result = await uploadDistrictNewsletterFile(districtId, file);
      setFilePath(result.path);
    } catch (err: unknown) {
      setFileName(null);
      setFilePath(null);
      setErrorMessage(describeUploadError(err));
    } finally {
      setFileUploading(false);
    }
  };

  const removeFile = () => { setFilePath(null); setFileName(null); };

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
      await updateDistrictNewsletter(districtId, newsletterId, {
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
        <div className="flex items-center justify-center py-20"><ListPageSkeleton /></div>
      </ProtectedRoute>
    );
  }

  return (
    <ProtectedRoute>
      <div className="flex w-full flex-col gap-6">
        <PageHead title={"Edit Newsletter"} lead={districtName} back={listUrl} />

        <Section icon={FileText} title="Newsletter Details" number={1}>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5 sm:col-span-2">
              <Req hint="(max 50 chars)">Title</Req>
              <Input value={title} onChange={handleTitleChange} placeholder="Newsletter title" maxLength={50} />
              <p className="text-xs text-text-secondary text-right">{title.length}/50</p>
            </div>
            <div className="space-y-1.5">
              <Req>Publish Date</Req>
              <DateField value={publishDate} onChange={setPublishDate} />
            </div>
            <div className="space-y-1.5">
              <Req>Publish Time</Req>
              <Input type="time" value={publishTime} onChange={(e) => setPublishTime(e.target.value)} />
            </div>
          </div>
        </Section>

        <Section icon={Link2} title="Attachment" number={2}>
          <div className="space-y-4">
            <div className="flex gap-6">
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="radio" name="attachmentType" checked={attachmentType === "link"} onChange={() => { setAttachmentType("link"); setFilePath(null); setFileName(null); }} className="h-4 w-4 text-primary focus:ring-primary" />
                <span className="text-sm font-medium">Save Link</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="radio" name="attachmentType" checked={attachmentType === "file"} onChange={() => { setAttachmentType("file"); setLinkUrl(""); }} className="h-4 w-4 text-primary focus:ring-primary" />
                <span className="text-sm font-medium">Attach File (PDF)</span>
              </label>
            </div>

            {attachmentType === "link" && (
              <div className="space-y-1.5">
                <Req>Link URL</Req>
                <Input value={linkUrl} onChange={(e) => setLinkUrl(e.target.value)} placeholder="https://example.com" type="url" />
              </div>
            )}

            {attachmentType === "file" && (
              <div className="space-y-2">
                <Req>PDF File</Req>
                {fileName ? (
                  <div className="flex items-center gap-3 p-3 rounded-lg border bg-muted/30">
                    <FileUp className="h-5 w-5 text-primary shrink-0" />
                    <span className="text-sm font-medium flex-1 truncate">{fileName}</span>
                    {fileUploading && <RotaryLoader size="sm" />}
                    <button aria-label="Remove file" onClick={removeFile} className="p-1 rounded-full hover:bg-destructive/10 text-text-error-primary"><X className="h-4 w-4" /></button>
                  </div>
                ) : (
                  <div>
                    <button onClick={() => fileInputRef.current?.click()} className="flex items-center gap-2 px-4 py-3 border border-dashed border-border-button-default rounded-lg hover:border-border-button-hover transition-colors text-text-secondary">
                      <Upload className="h-4 w-4" /><span className="text-sm">Upload PDF file</span>
                    </button>
                    <p className="text-xs text-text-secondary mt-1.5">{documentUploadHint(PDF_ONLY_EXTENSIONS)}</p>
                  </div>
                )}
                <input ref={fileInputRef} type="file" className="hidden" accept=".pdf" onChange={handleFileSelect} />
              </div>
            )}
          </div>
        </Section>

        <Section icon={Bell} title="Notification Settings" number={3}>
          <div className="space-y-4">
            <label className="flex items-center gap-3 cursor-pointer">
              <input type="checkbox" checked={isSendEmail} onChange={(e) => setIsSendEmail(e.target.checked)} className={agCheck} />
              <span className="text-sm font-medium">Notify members via Email</span>
              {isSendEmail && <RecipientBadge scope="district" districtId={districtId} />}
            </label>
          </div>
        </Section>

        <div className="flex flex-wrap justify-end gap-2 pb-8">
          <Button variant="outline" asChild><Link href={listUrl}>Cancel</Link></Button>
          <Button onClick={handleSave} disabled={saving}>
            {saving ? <RotaryLoader size="sm" /> : <><Send className="mr-2 h-4 w-4" />Update Newsletter</>}
          </Button>
        </div>

        <SuccessAlert open={!!successMessage} title="Success" description={successMessage || ""} onOk={() => router.push(listUrl)} />
        <ErrorAlert open={!!errorMessage} title="Error" description={errorMessage || ""} onOk={() => setErrorMessage(null)} />
      </div>
    </ProtectedRoute>
  );
}
