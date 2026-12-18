"use client";

import { RecordLoading, FormHead, FormFoot } from "../../recordParts";

import { AgCard, AgSectionHead } from "@/components/ag/AgUi";
import { useState, useEffect, useRef } from "react";
import DateField from "@/components/DateField";
import { useParams } from "next/navigation";
import { useRouter } from "@/lib/curtainRouter";
import { getClub, createDocument, uploadDocumentFile } from "@/services/api";
import { documentUploadHint, validateDocumentFile, describeUploadError, DOC_EXTENSIONS } from "@/lib/uploadValidate";
import { Button, Input, Label } from "@/components/sa/SaUi";
import SuccessAlert from "@/components/SuccessAlert";
import ErrorAlert from "@/components/ErrorAlert";
import { Upload, X, FileText, Send, FileUp } from "@/components/icons";
import RotaryLoader from "@/components/RotaryLoader";

import ProtectedRoute from "@/components/ProtectedRoute";
import { TEXT_INPUT_REGEX } from "@/lib/textInput";

function Req({ children, hint }: { children: React.ReactNode; hint?: string }) {
  return (
    <Label className="text-body-medium text-text-primary">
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

export default function DocumentsAddPage() {
  const params = useParams();
  const router = useRouter();
  const clubId = Number(params.id);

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

  const fileInputRef = useRef<HTMLInputElement>(null);

  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const today = new Date().toISOString().split("T")[0];

  useEffect(() => {
    async function init() {
      try {
        const club = await getClub(clubId);
        setClubName(club.clubName);
      } catch (err: any) {
        setErrorMessage(err?.response?.data?.message || err?.response?.data || "Failed to initialize.");
      } finally {
        setLoading(false);
      }
    }
    init();
  }, [clubId]);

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
      await createDocument(clubId, {
        title: title.trim(),
        accessType,
        filePath: savedPath!,
        originalFileName: savedOriginalName,
        publishDateTime: `${publishDate}T${publishTime}:00`,
        expiryDateTime: `${expiryDate}T${expiryTime}:00`,
      });
      setSuccessMessage("Document created successfully.");
      setTimeout(() => router.push(`/clubs/${clubId}/documents`), 2000);
    } catch (err: any) {
      setErrorMessage(err?.response?.data?.message || err?.response?.data || "Failed to save document.");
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
      <div className="mx-auto flex max-w-5xl flex-col gap-5 pb-10">
                <FormHead back={`/clubs/${clubId}/documents`} title={"Add Document"} lead={<>{clubName}</>} />
        {/* 1. Document Details */}
        <Section icon={FileText} title="Document Details" number={1}>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="flex flex-col gap-1.5 sm:col-span-2">
              <Req hint="(max 50 chars)">Title</Req>
              <Input value={title} onChange={handleTitleChange} placeholder="Document title" maxLength={50} />
              <p className="m-0 text-end text-caption-1-regular tabular-nums text-text-tertiary">{title.length}/50</p>
            </div>
            <div className="flex flex-col gap-1.5 sm:col-span-2">
              <Req>Access Type</Req>
              <div className="flex gap-6">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="radio"
                    name="accessType"
                    checked={accessType === "view_only"}
                    onChange={() => setAccessType("view_only")}
                    className="h-4 w-4 text-primary focus:ring-primary"
                  />
                  <span className="text-sm font-medium">View Only</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="radio"
                    name="accessType"
                    checked={accessType === "downloadable"}
                    onChange={() => setAccessType("downloadable")}
                    className="h-4 w-4 text-primary focus:ring-primary"
                  />
                  <span className="text-sm font-medium">Downloadable</span>
                </label>
              </div>
            </div>
          </div>
        </Section>

        {/* 2. Attachment */}
        <Section icon={FileUp} title="Attachment" number={2}>
          <div className="space-y-2">
            <Req>File</Req>
            {fileName ? (
              <div className="flex items-center gap-3 p-3 rounded-lg border bg-background-tertiary-default">
                <FileUp className="h-5 w-5 text-primary shrink-0" />
                <span className="text-sm font-medium flex-1 truncate">{fileName}</span>
                {fileUploading && <RotaryLoader size="sm" />}
                <button onClick={removeFile} aria-label="Remove file" className="p-1 rounded-full hover:bg-destructive/10 text-text-error-primary">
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
                  <span className="text-sm">Upload file</span>
                </button>
                <p className="text-xs text-text-tertiary mt-1.5">{documentUploadHint(DOC_EXTENSIONS)}</p>
              </div>
            )}
            <input ref={fileInputRef} type="file" className="hidden" accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx" onChange={handleFileSelect} />
          </div>
        </Section>

        {/* 3. Schedule */}
        <Section icon={FileText} title="Schedule" number={3}>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="flex flex-col gap-1.5">
              <Req>Publish Date</Req>
              <DateField value={publishDate} onChange={setPublishDate} min={today} />
            </div>
            <div className="flex flex-col gap-1.5">
              <Req>Publish Time</Req>
              <Input type="time" value={publishTime} onChange={(e) => setPublishTime(e.target.value)} />
            </div>
            <div className="flex flex-col gap-1.5">
              <Req>Expiry Date</Req>
              <DateField value={expiryDate} onChange={setExpiryDate} min={today} />
            </div>
            <div className="flex flex-col gap-1.5">
              <Req>Expiry Time</Req>
              <Input type="time" value={expiryTime} onChange={(e) => setExpiryTime(e.target.value)} />
            </div>
          </div>
        </Section>

        {/* Save Button */}
        <FormFoot cancel={`/clubs/${clubId}/documents`}>
          <Button onClick={handleSave} disabled={saving}>
            {saving ? <RotaryLoader size="sm" /> : <><Send className="mr-2 h-4 w-4" />Save Document</>}
          </Button>
        </FormFoot>

        <SuccessAlert open={!!successMessage} title="Success" description={successMessage || ""} onOk={() => router.push(`/clubs/${clubId}/documents`)} />
        <ErrorAlert open={!!errorMessage} title="Error" description={errorMessage || ""} onOk={() => setErrorMessage(null)} />
      </div>
    </ProtectedRoute>
  );
}
