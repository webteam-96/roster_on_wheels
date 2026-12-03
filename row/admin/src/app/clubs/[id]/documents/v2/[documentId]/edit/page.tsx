"use client";

/**
 * Documents v2 — Edit Document.
 *
 * Same data semantics as the v1 edit page: every field, every API call, every
 * validation rule is preserved verbatim — including the "only validate past
 * dates if changed" exemption so existing past publish/expiry timestamps stay
 * editable. Only the visual presentation differs (V2FormShell wrapper,
 * dot-accented section headers, sticky save bar).
 *
 * v2 reads ONLY `?returnTo=` — no `returnUrl`, no `backUrl`.
 */

import { useEffect, useRef, useState } from "react";
import DateField from "@/components/DateField";
import { useParams } from "next/navigation";
import {
  Upload, X, Info, FileText, FileUp, Calendar, Eye, Download,
} from "@/components/icons";
import {
  getClub,
  getDocument,
  updateDocument,
  uploadDocumentFile,
} from "@/services/api";
import { documentUploadHint, validateDocumentFile, describeUploadError, DOC_EXTENSIONS } from "@/lib/uploadValidate";
import V2FormShell, { useV2ReturnTo } from "@/components/v2/V2FormShell";
import ClubAdminShell from "@/components/v2/ClubAdminShell";
import RotaryLoader from "@/components/RotaryLoader";
import SuccessAlert from "@/components/SuccessAlert";
import ErrorAlert from "@/components/ErrorAlert";
import ProtectedRoute from "@/components/ProtectedRoute";
import { useSyncClubIdFromUrl } from "@/hooks/useSyncClubIdFromUrl";
import { TEXT_INPUT_REGEX } from "@/lib/textInput";
import { ListPageSkeleton } from "@/components/row/AppKit";

const TOP_MESSAGE = "Update club document details. Changing access type instantly switches whether members can download the file.";

function FieldLabel({ children, hint }: { children: React.ReactNode; hint?: string; dot: string }) {
  return (
    <div className="mb-1.5 flex items-center gap-1.5">
      <label className="text-body-medium text-text-primary">
        {children}<span className="ml-0.5 text-destructive">*</span>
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

function RadioPill({
  checked, onChange, label, icon: Icon,
}: { checked: boolean; onChange: () => void; label: string; icon: React.ElementType }) {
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

export default function DocumentsV2EditPage() {
  useSyncClubIdFromUrl();
  const params = useParams();
  const clubId = Number(params.id);
  const documentId = Number(params.documentId);
  const { navigateAfterSave } = useV2ReturnTo(`/clubs/${clubId}/documents/v2`);

  const [clubName, setClubName] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [title, setTitle] = useState("");
  const [accessType, setAccessType] = useState<string>("downloadable");
  const [publishDate, setPublishDate] = useState("");
  const [publishTime, setPublishTime] = useState("");
  const [expiryDate, setExpiryDate] = useState("");
  const [expiryTime, setExpiryTime] = useState("");
  const [filePath, setFilePath] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [originalFileName, setOriginalFileName] = useState<string | null>(null);
  const [fileUploading, setFileUploading] = useState(false);
  // The picked file is uploaded on Save, after every check passes, so a rejected save leaves no orphan file.
  const [pendingFile, setPendingFile] = useState<File | null>(null);

  // Track original dates to allow existing past dates (matches v1 behavior)
  const [originalPublishDateTime, setOriginalPublishDateTime] = useState("");
  const [originalExpiryDateTime, setOriginalExpiryDateTime] = useState("");

  const fileInputRef = useRef<HTMLInputElement>(null);

  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [showSuccessDialog, setShowSuccessDialog] = useState(false);

  useEffect(() => {
    async function init() {
      try {
        const [club, doc] = await Promise.all([
          getClub(clubId),
          getDocument(clubId, documentId),
        ]);
        setClubName(club.clubName);

        setTitle(doc.title || "");
        setAccessType(doc.accessType || "downloadable");
        setFilePath(doc.filePath || null);
        setOriginalFileName(doc.originalFileName || null);
        if (doc.filePath) {
          setFileName(doc.originalFileName || doc.filePath.split("/").pop() || null);
        }

        if (doc.publishDateTime) {
          const pdt = new Date(doc.publishDateTime);
          const pd = pdt.toISOString().split("T")[0];
          const pt = pdt.toTimeString().slice(0, 5);
          setPublishDate(pd);
          setPublishTime(pt);
          setOriginalPublishDateTime(`${pd}T${pt}:00`);
        }

        if (doc.expiryDateTime) {
          const edt = new Date(doc.expiryDateTime);
          const ed = edt.toISOString().split("T")[0];
          const et = edt.toTimeString().slice(0, 5);
          setExpiryDate(ed);
          setExpiryTime(et);
          setOriginalExpiryDateTime(`${ed}T${et}:00`);
        }
      } catch (err: unknown) {
        const e = err as { response?: { data?: { message?: string } } };
        setErrorMessage(e?.response?.data?.message || "Failed to load document.");
      } finally {
        setLoading(false);
      }
    }
    init();
  }, [clubId, documentId]);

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
      validateDocumentFile(file, DOC_EXTENSIONS);
    } catch (err: unknown) {
      setErrorMessage(describeUploadError(err));
      return;
    }

    setFileName(file.name);
    setPendingFile(file);
  };

  const removeFile = () => {
    setPendingFile(null); setFilePath(null);
    setFileName(null);
    setOriginalFileName(null);
  };

  const handleSave = async () => {
    if (!title.trim()) { setErrorMessage("Title is required."); return; }
    if (title.trim().length > 50) { setErrorMessage("Title must be 50 characters or less."); return; }
    if (!filePath && !pendingFile) { setErrorMessage("Please upload a file."); return; }
    if (fileUploading) { setErrorMessage("Please wait for file to finish uploading."); return; }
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

    setSaving(true);
    try {
      let savedPath = filePath;
      let savedOriginalName = originalFileName;
      if (pendingFile) {
        setFileUploading(true);
        try {
          const result = await uploadDocumentFile(clubId, pendingFile);
          savedPath = result.path;
          savedOriginalName = result.originalName || pendingFile.name;
          // Keep the uploaded path so a retry after a failed save does not upload again.
          setFilePath(savedPath);
          setOriginalFileName(savedOriginalName);
          setPendingFile(null);
        } catch (err: unknown) {
          setErrorMessage(describeUploadError(err));
          return;
        } finally {
          setFileUploading(false);
        }
      }
      await updateDocument(clubId, documentId, {
        title: title.trim(),
        accessType,
        filePath: savedPath!,
        originalFileName: savedOriginalName,
        publishDateTime: publishDTStr,
        expiryDateTime: expiryDTStr,
      });
      setSuccessMessage("Document updated successfully.");
      setShowSuccessDialog(true);
    } catch (err: unknown) {
      const e = err as { response?: { data?: { message?: string } } };
      setErrorMessage(e?.response?.data?.message || "Failed to update document.");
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
        pageTitle="Edit Document"
        activeNavHref="/club-admin-dashboard/communication"
      >
      <V2FormShell
        title="Edit Document"
        subtitle={clubName}
        defaultBack={`/clubs/${clubId}/documents/v2`}
        saving={saving}
        saveLabel="Update Document"
        onSave={handleSave}
        banner={
          <div className="flex items-start gap-2 text-status-blue-text">
            <Info className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{TOP_MESSAGE}</span>
          </div>
        }
      >
        {/* 1. Document Details */}
        <SectionCard number={1} icon={FileText} title="Document Details" dot="bg-accent-700">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <FieldLabel hint="(max 50 chars)" dot="bg-accent-700">Title</FieldLabel>
              <input
                type="text"
                value={title}
                onChange={handleTitleChange}
                placeholder="Document title"
                maxLength={50}
                className="w-full px-3 py-2 text-sm border border-separator-border rounded-2lg outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring"
              />
              <p className="text-xs text-text-tertiary text-right mt-0.5">{title.length}/50</p>
            </div>
            <div className="sm:col-span-2">
              <FieldLabel dot="bg-accent-700">Access Type</FieldLabel>
              <div className="flex flex-wrap gap-2 mt-1">
                <RadioPill
                  checked={accessType === "view_only"}
                  onChange={() => setAccessType("view_only")}
                  label="View Only"
                  icon={Eye}
                />
                <RadioPill
                  checked={accessType === "downloadable"}
                  onChange={() => setAccessType("downloadable")}
                  label="Downloadable"
                  icon={Download}
                />
              </div>
            </div>
          </div>
        </SectionCard>

        {/* 2. Attachment */}
        <SectionCard number={2} icon={FileUp} title="Attachment" dot="bg-accent-700">
          <div className="space-y-2">
            <FieldLabel dot="bg-accent-700">File</FieldLabel>
            {fileName ? (
              <div className="flex items-center gap-3 p-3 rounded-lg border border-transparent bg-status-lime-background">
                <FileUp className="h-5 w-5 text-status-lime-text shrink-0" />
                <span className="text-sm font-medium text-status-lime-text flex-1 truncate">{fileName}</span>
                {fileUploading && <RotaryLoader size="sm" />}
                <button
                  type="button"
                  onClick={removeFile}
                  className="p-1 rounded-full hover:bg-status-rose-background text-status-rose-text"
                  aria-label="Remove file"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <div>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex items-center gap-2 px-4 py-3 border-2 border-dashed border-separator-border rounded-lg hover:border-blue-300 transition-colors text-text-secondary"
                >
                  <Upload className="h-4 w-4" />
                  <span className="text-sm">Upload file</span>
                </button>
                <p className="text-xs text-text-tertiary mt-1.5">{documentUploadHint(DOC_EXTENSIONS)}</p>
              </div>
            )}
            <input
              ref={fileInputRef}
              type="file"
              className="hidden"
              accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx"
              onChange={handleFileSelect}
            />
          </div>
        </SectionCard>

        {/* 3. Schedule */}
        <SectionCard number={3} icon={Calendar} title="Schedule" dot="bg-accent-700">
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
            <div>
              <FieldLabel dot="bg-accent-700">Expiry Date</FieldLabel>
              <DateField value={expiryDate} onChange={setExpiryDate} className="w-full px-3 py-2 text-sm border border-separator-border rounded-2lg outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring" />
            </div>
            <div>
              <FieldLabel dot="bg-accent-700">Expiry Time</FieldLabel>
              <input
                type="time"
                value={expiryTime}
                onChange={(e) => setExpiryTime(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-separator-border rounded-2lg outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring"
              />
            </div>
          </div>
        </SectionCard>

        <SuccessAlert
          open={showSuccessDialog}
          title="Saved"
          description={successMessage || "Document updated successfully."}
          onOk={() => { setShowSuccessDialog(false); setSuccessMessage(null); navigateAfterSave(); }}
        />
        <ErrorAlert open={!!errorMessage} title="Error" description={errorMessage || ""} onOk={() => setErrorMessage(null)} />
      </V2FormShell>
      </ClubAdminShell>
    </ProtectedRoute>
  );
}
