"use client";

/**
 * District Documents v2 — Add Document.
 *
 * District-scoped mirror of the club v2 add page. Same data semantics, every
 * field, every validation rule preserved verbatim. Only the chrome differs
 * (DistrictAdminShell wrapper, district-scoped API calls, districtId source).
 *
 * v2 reads ONLY `?returnTo=` — no `returnUrl`, no `backUrl`.
 *
 * districtId comes from URL params (source of truth) and is pushed into
 * AuthContext.selectedDistrictId on mount so the shell scope-picker stays
 * in sync — mirrors useSyncClubIdFromUrl's pattern.
 */

import { useEffect, useRef, useState } from "react";
import DateField from "@/components/DateField";
import { useParams } from "next/navigation";
import { Upload, X, Info, FileText, FileUp, Calendar, Eye, Download } from "@/components/icons";
import { getDistrict, createDistrictDocument, uploadDistrictDocumentFile } from "@/services/api";
import { documentUploadHint, validateDocumentFile, describeUploadError, DOC_EXTENSIONS } from "@/lib/uploadValidate";
import V2FormShell, { useV2ReturnTo } from "@/components/v2/V2FormShell";
import DistrictAdminShell from "@/components/v2/DistrictAdminShell";
import DistrictCommunicationTabBar from "@/components/dashboard/DistrictCommunicationTabBar";
import RotaryLoader from "@/components/RotaryLoader";
import SuccessAlert from "@/components/SuccessAlert";
import ErrorAlert from "@/components/ErrorAlert";
import ProtectedRoute from "@/components/ProtectedRoute";
import { useAuth } from "@/contexts/AuthContext";
import { TEXT_INPUT_REGEX } from "@/lib/textInput";
import { FieldLabel, SectionCard, agField } from "@/app/districts/[id]/agFormParts";
import { ListPageSkeleton } from "@/components/row/AppKit";

const TOP_MESSAGE = "Upload district documents (constitution, bylaws, forms, attachments). Choose 'View Only' to restrict downloads or 'Downloadable' to let members save the file locally.";

function RadioPill({
  checked, onChange, label, icon: Icon,
}: { checked: boolean; onChange: () => void; label: string; icon: React.ElementType }) {
  return (
    <label
      className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg border-2 cursor-pointer transition-all text-sm font-medium
        ${checked
          ? "border-accent-500 bg-background-secondary-default text-accent-700"
          : "border-border-button-default text-text-secondary hover:border-accent-500 hover:text-text-primary"
        }`}
    >
      <input type="radio" checked={checked} onChange={onChange} className="sr-only" />
      <div className={`h-4 w-4 rounded-full border-2 flex items-center justify-center ${checked ? "border-accent-500" : "border-border-button-default"}`}>
        {checked && <div className="h-2 w-2 rounded-full bg-button-primary" />}
      </div>
      <Icon className="h-3.5 w-3.5" />
      {label}
    </label>
  );
}

// Inline mirror of useSyncClubIdFromUrl for district scope. Kept here (not a
// shared hook) to match the district upcoming-events v2 pattern.
function useSyncDistrictIdFromUrl(): void {
  const params = useParams();
  const rawId = params?.id;
  const urlDistrictId = typeof rawId === "string" ? Number(rawId) : NaN;
  const { selectedDistrictId, selectScope } = useAuth();

  useEffect(() => {
    if (
      Number.isFinite(urlDistrictId) &&
      urlDistrictId > 0 &&
      urlDistrictId !== selectedDistrictId
    ) {
      selectScope({ districtId: urlDistrictId });
    }
  }, [urlDistrictId, selectedDistrictId, selectScope]);
}

export default function DistrictDocumentsV2AddPage() {
  useSyncDistrictIdFromUrl();
  const params = useParams();
  const districtId = Number(params.id);
  const { navigateAfterSave } = useV2ReturnTo(`/district-admin-dashboard/communication?tab=documents`);

  const [districtName, setDistrictName] = useState("");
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

  const fileInputRef = useRef<HTMLInputElement>(null);

  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [showSuccessDialog, setShowSuccessDialog] = useState(false);

  const today = new Date().toISOString().split("T")[0];

  useEffect(() => {
    async function init() {
      try {
        const district = await getDistrict(districtId);
        setDistrictName(`District ${district.districtNumber}`);
      } catch (err: unknown) {
        const e = err as { response?: { status?: number; data?: { message?: string } | string } };
        if (e?.response?.status === 403) {
          setErrorMessage("You don't have permission to add documents for this district.");
        } else {
          const msg = typeof e?.response?.data === "string"
            ? e.response.data
            : e?.response?.data?.message;
          setErrorMessage(msg || "Failed to initialize.");
        }
      } finally {
        setLoading(false);
      }
    }
    init();
  }, [districtId]);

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
    const publishDT = new Date(`${publishDate}T${publishTime}:00`);
    if (publishDT < new Date()) { setErrorMessage("Publish Date & Time cannot be in the past."); return; }
    if (!expiryDate || !expiryTime) { setErrorMessage("Expiry Date & Time is required."); return; }
    const expiryDT = new Date(`${expiryDate}T${expiryTime}:00`);
    if (expiryDT < new Date()) { setErrorMessage("Expiry Date & Time cannot be in the past."); return; }
    if (expiryDT < publishDT) { setErrorMessage("Expiry Date & Time must be on or after Publish Date & Time."); return; }

    setSaving(true);
    try {
      let savedPath = filePath;
      let savedOriginalName = originalFileName;
      if (pendingFile) {
        setFileUploading(true);
        try {
          const result = await uploadDistrictDocumentFile(districtId, pendingFile);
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
      await createDistrictDocument(districtId, {
        title: title.trim(),
        accessType,
        filePath: savedPath!,
        originalFileName: savedOriginalName,
        publishDateTime: `${publishDate}T${publishTime}:00`,
        expiryDateTime: `${expiryDate}T${expiryTime}:00`,
      });
      setSuccessMessage("Document created successfully.");
      setShowSuccessDialog(true);
    } catch (err: unknown) {
      const e = err as { response?: { status?: number; data?: { message?: string } | string } };
      if (e?.response?.status === 403) {
        setErrorMessage("You don't have permission to add documents for this district.");
      } else {
        const msg = typeof e?.response?.data === "string"
          ? e.response.data
          : e?.response?.data?.message;
        setErrorMessage(msg || "Failed to save document.");
      }
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <ProtectedRoute>
        <DistrictAdminShell
          pageTitle="Add District Document"
          activeNavHref="/district-admin-dashboard/communication"
        >
          <div className="flex items-center justify-center py-20">
            <ListPageSkeleton />
          </div>
        </DistrictAdminShell>
      </ProtectedRoute>
    );
  }

  return (
    <ProtectedRoute>
      <DistrictAdminShell
        pageTitle="Add District Document"
        activeNavHref="/district-admin-dashboard/communication"
      >
        <div className="mb-4">
          <DistrictCommunicationTabBar />
        </div>
        <V2FormShell
          title="Add District Document"
          subtitle={districtName}
          defaultBack={`/districts/${districtId}/documents`}
          saving={saving}
          saveLabel="Save Document"
          onSave={handleSave}
          banner={
            <div className="flex items-start gap-2 text-accent-700">
              <Info className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{TOP_MESSAGE}</span>
            </div>
          }
        >
          {/* 1. Document Details */}
          <SectionCard number={1} icon={FileText} title="Document Details" dot="bg-button-primary">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <FieldLabel hint="(max 50 chars)" dot="bg-button-primary">Title</FieldLabel>
                <input
                  type="text"
                  value={title}
                  onChange={handleTitleChange}
                  placeholder="Document title"
                  maxLength={50}
                  className={agField}
                />
                <p className="text-xs text-text-tertiary text-right mt-0.5">{title.length}/50</p>
              </div>
              <div className="sm:col-span-2">
                <FieldLabel dot="bg-button-primary">Access Type</FieldLabel>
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
          <SectionCard number={2} icon={FileUp} title="Attachment" dot="bg-button-primary">
            <div className="space-y-2">
              <FieldLabel dot="bg-button-primary">File</FieldLabel>
              {fileName ? (
                <div className="flex items-center gap-3 p-3 rounded-lg border border-status-lime-background bg-status-lime-background">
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
                    className="flex items-center gap-2 px-4 py-3 border border-dashed border-border-button-default border-border-button-default rounded-lg hover:border-accent-500 transition-colors text-text-secondary"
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
          <SectionCard number={3} icon={Calendar} title="Schedule" dot="bg-button-primary">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <FieldLabel dot="bg-button-primary">Publish Date</FieldLabel>
                <DateField value={publishDate} onChange={setPublishDate} min={today} className={agField} />
              </div>
              <div>
                <FieldLabel dot="bg-button-primary">Publish Time</FieldLabel>
                <input
                  type="time"
                  value={publishTime}
                  onChange={(e) => setPublishTime(e.target.value)}
                  className={agField}
                />
              </div>
              <div>
                <FieldLabel dot="bg-button-primary">Expiry Date</FieldLabel>
                <DateField value={expiryDate} onChange={setExpiryDate} min={today} className={agField} />
              </div>
              <div>
                <FieldLabel dot="bg-button-primary">Expiry Time</FieldLabel>
                <input
                  type="time"
                  value={expiryTime}
                  onChange={(e) => setExpiryTime(e.target.value)}
                  className={agField}
                />
              </div>
            </div>
          </SectionCard>

          <SuccessAlert
            open={showSuccessDialog}
            title="Saved"
            description={successMessage || "Document saved successfully."}
            onOk={() => { setShowSuccessDialog(false); setSuccessMessage(null); navigateAfterSave(); }}
          />
          <ErrorAlert open={!!errorMessage} title="Error" description={errorMessage || ""} onOk={() => setErrorMessage(null)} />
        </V2FormShell>
      </DistrictAdminShell>
    </ProtectedRoute>
  );
}
