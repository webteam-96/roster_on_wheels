"use client";

/**
 * Social Media Links v2 — Edit Social Link.
 *
 * Extracted from the v1 inline edit dialog in
 * `app/clubs/[id]/website-data/social_media_links/page.tsx`. Every field,
 * every API call, every validation rule is preserved verbatim. Only the
 * visual presentation differs (V2FormShell wrapper, dot-accented section
 * headers, sticky save bar).
 *
 * v2 reads ONLY `?returnTo=` — no `returnUrl`, no `backUrl`.
 */

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { Share2, Link2, ToggleRight } from "@/components/icons";
import {
  getClub,
  getClubSocialLinks,
  updateClubSocialLink,
} from "@/services/api";
import { ClubSocialLink, SOCIAL_PLATFORMS } from "@/types/socialLink";
import V2FormShell, { useV2ReturnTo } from "@/components/v2/V2FormShell";
import ClubAdminShell from "@/components/v2/ClubAdminShell";
import RotaryLoader from "@/components/RotaryLoader";
import SuccessAlert from "@/components/SuccessAlert";
import ErrorAlert from "@/components/ErrorAlert";
import ProtectedRoute from "@/components/ProtectedRoute";
import { useSyncClubIdFromUrl } from "@/hooks/useSyncClubIdFromUrl";
import { ListPageSkeleton } from "@/components/row/AppKit";

import { V2Select } from "@/app/clubs/[id]/v2/ClubV2Kit";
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
    <div className="rounded-2lg border border-border-button-default bg-background-primary-default mb-4 overflow-hidden">
      <div className="flex items-center gap-3 px-6 py-4 border-b border-separator-border">
        <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-background-tertiary-default text-caption-1-medium text-text-secondary tabular-nums">{number}</span>
        <Icon className="size-4 shrink-0 text-text-tertiary" aria-hidden />
        <h3 className="text-headline-semibold text-text-primary">{title}</h3>
      </div>
      <div className="p-6">{children}</div>
    </div>
  );
}

export default function SocialMediaLinksV2EditPage() {
  useSyncClubIdFromUrl();
  const params = useParams();
  const clubId = Number(params.id);
  const linkId = Number((params as { linkId: string }).linkId);
  const { navigateAfterSave } = useV2ReturnTo(`/clubs/${clubId}/website-data/social_media_links/v2`);

  const [clubName, setClubName] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [originalLink, setOriginalLink] = useState<ClubSocialLink | null>(null);

  // Form fields — preserved verbatim from v1.
  const [formPlatform, setFormPlatform] = useState("");
  const [formLinkUrl, setFormLinkUrl] = useState("");
  const [formIsActive, setFormIsActive] = useState("1");

  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [showSuccessDialog, setShowSuccessDialog] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function init() {
      try {
        const [club, links] = await Promise.all([
          getClub(clubId),
          getClubSocialLinks(clubId),
        ]);
        if (cancelled) return;
        setClubName(club.clubName);
        const found = links.find((l) => l.id === linkId);
        if (!found) {
          setErrorMessage("Social link not found.");
          return;
        }
        setOriginalLink(found);
        setFormPlatform(found.platform);
        setFormLinkUrl(found.linkUrl);
        setFormIsActive(found.isActive ? "1" : "0");
      } catch (err: unknown) {
        const e = err as { response?: { data?: { message?: string } } };
        if (!cancelled) setErrorMessage(e?.response?.data?.message || "Failed to initialize.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    init();
    return () => { cancelled = true; };
  }, [clubId, linkId]);

  const handleSave = async () => {
    if (!originalLink) { setErrorMessage("Social link not loaded yet."); return; }
    if (!formPlatform) { setErrorMessage("Please select a social media platform."); return; }
    if (!formLinkUrl.trim()) { setErrorMessage("Please enter the link URL."); return; }

    setSaving(true);
    try {
      await updateClubSocialLink(clubId, originalLink.id, {
        platform: formPlatform,
        linkUrl: formLinkUrl.trim(),
        sortOrder: originalLink.sortOrder,
        isActive: formIsActive === "1",
      });
      setSuccessMessage("Social link updated successfully.");
      setShowSuccessDialog(true);
    } catch (err: unknown) {
      const anyErr = err as { response?: { data?: { message?: string } | string }; message?: string };
      const apiMsg =
        (typeof anyErr.response?.data === "object" && anyErr.response?.data?.message) ||
        (typeof anyErr.response?.data === "string" ? anyErr.response.data : undefined) ||
        anyErr.message ||
        "Failed to save social link.";
      setErrorMessage(apiMsg);
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <ProtectedRoute>
        <ClubAdminShell
          pageTitle="Edit Social Media Link"
          pageSubtitle="Update an existing social link"
          activeNavHref="/club-admin-dashboard/my-club-website"
        >
          <div className="flex items-center justify-center py-20">
            <ListPageSkeleton />
          </div>
        </ClubAdminShell>
      </ProtectedRoute>
    );
  }

  return (
    <ProtectedRoute>
      <ClubAdminShell
        pageTitle="Edit Social Media Link"
        pageSubtitle="Update an existing social link"
        activeNavHref="/club-admin-dashboard/my-club-website"
      >
      <V2FormShell
        title="Edit Social Link"
        subtitle={clubName}
        defaultBack={`/clubs/${clubId}/website-data/social_media_links/v2`}
        saving={saving}
        saveLabel="Update Social Link"
        onSave={handleSave}
      >
        {/* 1. Platform */}
        <SectionCard number={1} icon={Share2} title="Platform" dot="bg-accent-700">
          <FieldLabel dot="bg-accent-700" required>Social Media Platform</FieldLabel>
          <V2Select
            value={formPlatform}
            onChange={(e) => setFormPlatform(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-separator-border rounded-2lg outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring bg-background-primary-default"
          >
            <option value="">Select a platform</option>
            {SOCIAL_PLATFORMS.map((p) => (
              <option key={p.value} value={p.value}>{p.label}</option>
            ))}
          </V2Select>
        </SectionCard>

        {/* 2. Link URL */}
        <SectionCard number={2} icon={Link2} title="Link URL" dot="bg-accent-700">
          <FieldLabel dot="bg-accent-700" required>URL</FieldLabel>
          <input
            type="text"
            placeholder="https://…"
            value={formLinkUrl}
            onChange={(e) => setFormLinkUrl(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-separator-border rounded-2lg outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring"
          />
          <p className="text-xs text-text-tertiary mt-1.5">
            Full URL including protocol (https://). Will be made clickable on the public website.
          </p>
        </SectionCard>

        {/* 3. Status */}
        <SectionCard number={3} icon={ToggleRight} title="Visibility" dot="bg-accent-700">
          <FieldLabel dot="bg-accent-700">Status</FieldLabel>
          <V2Select
            value={formIsActive}
            onChange={(e) => setFormIsActive(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-separator-border rounded-2lg outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring bg-background-primary-default"
          >
            <option value="1">Active: shown on public website</option>
            <option value="0">Inactive: hidden</option>
          </V2Select>
        </SectionCard>

        <SuccessAlert
          open={showSuccessDialog}
          title="Saved"
          description={successMessage || "Social link updated successfully."}
          onOk={() => { setShowSuccessDialog(false); setSuccessMessage(null); navigateAfterSave(); }}
        />
        <ErrorAlert open={!!errorMessage} title="Error" description={errorMessage || ""} onOk={() => setErrorMessage(null)} />
      </V2FormShell>
      </ClubAdminShell>
    </ProtectedRoute>
  );
}
