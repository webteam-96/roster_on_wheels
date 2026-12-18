"use client";

import { useState, useEffect, useMemo } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { useRouter } from "@/lib/curtainRouter";
import { getDistrict, getDistrictGreetingSettings, updateDistrictGreetingSettings } from "@/services/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import SuccessAlert from "@/components/SuccessAlert";
import ErrorAlert from "@/components/ErrorAlert";
import { ArrowLeft, MessageSquare, Mail, Info } from "@/components/icons";
import Link from "next/link";
import DistrictAdminShell from "@/components/v2/DistrictAdminShell";
import { useSyncDistrictIdFromUrl } from "@/hooks/useSyncDistrictIdFromUrl";
import { useAuth } from "@/contexts/AuthContext";
import { districtYearRights, canEditYearless, isCurrentYearSelected, heldYearLabels } from "@/lib/adminYears";
import { useRotaryYears } from "@/hooks/useRotaryYears";
import ViewOnlyBadge from "@/components/ViewOnlyBadge";
import GreetingPauseNotice from "@/components/GreetingPauseNotice";
import { ListPageSkeleton } from "@/components/row/AppKit";
import { AgCard, AgPage, AgSectionHead } from "@/components/ag/AgUi";
import { Button as AgButton } from "@/components/base/buttons/button";
import { PageHead } from "@/app/districts/agAdminParts";

function Section({ title, number, children }: {
  icon: React.ElementType; title: string; number: number; children: React.ReactNode;
}) {
  return (
    <AgCard>
      <AgSectionHead title={`${number}. ${title}`} />
      {children}
    </AgCard>
  );
}

export default function DistrictGreetingsSettingsPage() {
  useSyncDistrictIdFromUrl();
  const params = useParams();
  const router = useRouter();
  const districtId = Number(params.id);
  const searchParams = useSearchParams();
  // Return target for Back / post-save — honors ?returnTo= (e.g. the Communication
  // tab's "Edit messages" link); falls back to the legacy district dashboard hub.
  const backTo = searchParams.get("returnTo") || `/districts/${districtId}/dashboard`;
  const { isSuperAdmin, isAdmin, user } = useAuth();
  // Greeting settings carry no Rotary year — they govern what goes out from now
  // on — so changing them needs CURRENT-year rights.
  const { years: rotaryYears, currentYearId } = useRotaryYears();
  const gRights = useMemo(() => districtYearRights(user?.scopedRoles, districtId), [user?.scopedRoles, districtId]);
  // ⚠️ AND the picker: greeting settings have no Rotary year, so the year-less
  // rule alone left Save on screen while a past year was selected — which reads
  // as the year rule having failed. Nothing else on the page changes.
  // searchParams is already declared above, so no second hook is added.
  const selectedYearId = Number(searchParams.get("yearId") ?? "") || 0;
  // The badge on these screens names the CURRENT year, not the member's own
  // years — those do not help here, because only a current-year admin can
  // ever change this data.
  const currentYearLabel = rotaryYears.find((y) => y.isCurrent)?.yearLabel ?? "";
  const canManage = (isSuperAdmin || isAdmin)
    && canEditYearless(gRights, currentYearId, isSuperAdmin)
    && isCurrentYearSelected(selectedYearId, currentYearId, gRights);
  const editableYears = heldYearLabels(gRights, rotaryYears.map((y) => ({ id: y.id, label: y.yearLabel })));

  const [districtName, setDistrictName] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [birthdayGreeting, setBirthdayGreeting] = useState("");
  const [isEnableBirthdayNotification, setIsEnableBirthdayNotification] = useState(false);
  const [anniversaryGreeting, setAnniversaryGreeting] = useState("");
  const [isEnableAnniversaryNotification, setIsEnableAnniversaryNotification] = useState(false);
  const [isGreetingSendPush, setIsGreetingSendPush] = useState(false);
  const [isEnableBirthdayEmail, setIsEnableBirthdayEmail] = useState(false);
  const [birthdayEmailFrom, setBirthdayEmailFrom] = useState("");
  const [birthdayEmailSubject, setBirthdayEmailSubject] = useState("");
  const [birthdayEmailMessage, setBirthdayEmailMessage] = useState("");
  const [isEnableAnniversaryEmail, setIsEnableAnniversaryEmail] = useState(false);
  const [anniversaryEmailFrom, setAnniversaryEmailFrom] = useState("");
  const [anniversaryEmailSubject, setAnniversaryEmailSubject] = useState("");
  const [anniversaryEmailMessage, setAnniversaryEmailMessage] = useState("");

  const [pauseInfo, setPauseInfo] = useState<{ paused: boolean; reviewedYear: string | null; currentYear: string | null }>({ paused: false, reviewedYear: null, currentYear: null });

  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    async function init() {
      try {
        const [d, settings] = await Promise.all([
          getDistrict(districtId),
          getDistrictGreetingSettings(districtId),
        ]);
        setDistrictName(`District ${d.districtNumber}`);
        setPauseInfo({ paused: !!settings.isGreetingPaused, reviewedYear: settings.greetingReviewedYearLabel || null, currentYear: settings.currentYearLabel || null });
        setBirthdayGreeting(settings.birthdayGreeting || "");
        setIsEnableBirthdayNotification(settings.isEnableBirthdayNotification || false);
        setAnniversaryGreeting(settings.anniversaryGreeting || "");
        setIsEnableAnniversaryNotification(settings.isEnableAnniversaryNotification || false);
        setIsGreetingSendPush(settings.isGreetingSendPush || false);
        setIsEnableBirthdayEmail(settings.isEnableBirthdayEmail || false);
        setBirthdayEmailFrom(settings.birthdayEmailFrom || "");
        setBirthdayEmailSubject(settings.birthdayEmailSubject || "");
        setBirthdayEmailMessage(settings.birthdayEmailMessage || "");
        setIsEnableAnniversaryEmail(settings.isEnableAnniversaryEmail || false);
        setAnniversaryEmailFrom(settings.anniversaryEmailFrom || "");
        setAnniversaryEmailSubject(settings.anniversaryEmailSubject || "");
        setAnniversaryEmailMessage(settings.anniversaryEmailMessage || "");
      } catch (err: any) {
        setErrorMessage(err?.response?.data?.message || err?.response?.data || "Failed to load settings.");
      } finally {
        setLoading(false);
      }
    }
    init();
  }, [districtId]);

  const handleSave = async () => {
    if (isEnableBirthdayNotification && !birthdayGreeting.trim()) {
      setErrorMessage("Birthday Greeting is required when Birthday Notification is enabled.");
      return;
    }
    if (isEnableAnniversaryNotification && !anniversaryGreeting.trim()) {
      setErrorMessage("Anniversary Greeting is required when Anniversary Notification is enabled.");
      return;
    }
    if (isEnableBirthdayEmail) {
      if (!birthdayEmailSubject.trim()) { setErrorMessage("Birthday Email 'Subject' is required when Birthday Email is enabled."); return; }
      if (!birthdayEmailMessage.trim()) { setErrorMessage("Birthday Email 'Message' is required when Birthday Email is enabled."); return; }
    }
    if (isEnableAnniversaryEmail) {
      if (!anniversaryEmailSubject.trim()) { setErrorMessage("Anniversary Email 'Subject' is required when Anniversary Email is enabled."); return; }
      if (!anniversaryEmailMessage.trim()) { setErrorMessage("Anniversary Email 'Message' is required when Anniversary Email is enabled."); return; }
    }

    setSaving(true);
    try {
      await updateDistrictGreetingSettings(districtId, {
        birthdayGreeting: birthdayGreeting.trim() || null,
        isEnableBirthdayNotification,
        anniversaryGreeting: anniversaryGreeting.trim() || null,
        isEnableAnniversaryNotification,
        isGreetingSendPush,
        isGreetingSendEmail: isEnableBirthdayEmail || isEnableAnniversaryEmail,
        isEnableBirthdayEmail,
        birthdayEmailFrom: birthdayEmailFrom.trim() || null,
        birthdayEmailSubject: birthdayEmailSubject.trim() || null,
        birthdayEmailMessage: birthdayEmailMessage.trim() || null,
        isEnableAnniversaryEmail,
        anniversaryEmailFrom: anniversaryEmailFrom.trim() || null,
        anniversaryEmailSubject: anniversaryEmailSubject.trim() || null,
        anniversaryEmailMessage: anniversaryEmailMessage.trim() || null,
      });
      setSuccessMessage("District greeting settings saved successfully.");
      setTimeout(() => router.push(backTo), 2000);
    } catch (err: any) {
      setErrorMessage(err?.response?.data?.message || err?.response?.data || "Failed to save greeting settings.");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <DistrictAdminShell pageTitle="Greetings Settings" activeNavHref="/district-admin-dashboard/communication"><div className="flex items-center justify-center py-20"><ListPageSkeleton /></div></DistrictAdminShell>;
  }

  return (
    <DistrictAdminShell pageTitle="Greetings Settings" pageSubtitle={districtName} activeNavHref="/district-admin-dashboard/communication">
      {!canManage && (
        <ViewOnlyBadge currentYearOnly={currentYearLabel} className="mb-4" />
      )}

      <AgPage>
        <PageHead back={backTo} title="Greetings" lead={`Birthday and anniversary wishes ${districtName ? `for ${districtName} ` : ""}members get in the app and by email.`} action={canManage ? <AgButton size="small" onClick={handleSave} disabled={saving}>{saving ? "Saving" : "Save settings"}</AgButton> : undefined} />

        <GreetingPauseNotice paused={pauseInfo.paused} reviewedYear={pauseInfo.reviewedYear} currentYear={pauseInfo.currentYear} />

        <Section icon={MessageSquare} title="In-App Notifications" number={1}>
          <div className="space-y-5">
            <label className="flex items-center gap-3 cursor-pointer">
              <input type="checkbox" checked={isEnableBirthdayNotification} onChange={(e) => setIsEnableBirthdayNotification(e.target.checked)} disabled={!canManage} className="h-4 w-4 rounded border-border-button-default text-primary focus:ring-primary" />
              <span className="text-sm font-medium">Enable Birthday Notifications</span>
            </label>
            {isEnableBirthdayNotification && (
              <div className="space-y-1.5 pl-7">
                <Label className="text-sm font-semibold text-foreground">Birthday Greeting<span className="text-destructive ml-0.5">*</span><span className="text-muted-foreground font-normal ml-1">(Any language, max 700 characters)</span></Label>
                <Textarea value={birthdayGreeting} onChange={(e) => setBirthdayGreeting(e.target.value)} placeholder="Enter birthday greeting message..." rows={4} maxLength={700} disabled={!canManage} />
                <p className="text-xs text-muted-foreground text-right">{birthdayGreeting.length}/700</p>
              </div>
            )}

            <label className="flex items-center gap-3 cursor-pointer">
              <input type="checkbox" checked={isEnableAnniversaryNotification} onChange={(e) => setIsEnableAnniversaryNotification(e.target.checked)} disabled={!canManage} className="h-4 w-4 rounded border-border-button-default text-primary focus:ring-primary" />
              <span className="text-sm font-medium">Enable Anniversary Notifications</span>
            </label>
            {isEnableAnniversaryNotification && (
              <div className="space-y-1.5 pl-7">
                <Label className="text-sm font-semibold text-foreground">Anniversary Greeting<span className="text-destructive ml-0.5">*</span><span className="text-muted-foreground font-normal ml-1">(Any language, max 700 characters)</span></Label>
                <Textarea value={anniversaryGreeting} onChange={(e) => setAnniversaryGreeting(e.target.value)} placeholder="Enter anniversary greeting message..." rows={4} maxLength={700} disabled={!canManage} />
                <p className="text-xs text-muted-foreground text-right">{anniversaryGreeting.length}/700</p>
              </div>
            )}


            <label className="flex items-center gap-3 cursor-pointer">
              <input type="checkbox" checked={isGreetingSendPush} onChange={(e) => setIsGreetingSendPush(e.target.checked)} disabled={!canManage} className="h-4 w-4 rounded border-border-button-default text-primary focus:ring-primary" />
              <span className="text-sm font-medium">Send In-App Push Notification</span>
            </label>
            <p className="text-xs text-muted-foreground pl-7 -mt-3">
              Also enables the daily &quot;celebrations today&quot; digest broadcast to every member with the app installed.
            </p>
          </div>
        </Section>

        {/* 2. Email Settings */}
        <Section icon={Mail} title="Email Settings" number={2}>
          <div className="space-y-5">
            <div className="space-y-4 border rounded-lg p-4">
              <label className="flex items-center gap-3 cursor-pointer">
                <input type="checkbox" checked={isEnableBirthdayEmail} onChange={(e) => setIsEnableBirthdayEmail(e.target.checked)} disabled={!canManage} className="h-4 w-4 rounded border-border-button-default text-primary focus:ring-primary" />
                <span className="text-sm font-semibold">Enable Birthday Email</span>
              </label>
              {isEnableBirthdayEmail && (
                <div className="space-y-4 pl-7">
                  <div className="space-y-1.5">
                    <Label className="text-sm font-semibold text-foreground">Subject<span className="text-destructive ml-0.5">*</span></Label>
                    <Input value={birthdayEmailSubject} onChange={(e) => setBirthdayEmailSubject(e.target.value)} placeholder="Email subject" disabled={!canManage} />
                  </div>
                  <div className="flex gap-3 rounded-lg border border-accent-200 bg-background-secondary-default p-3 text-sm text-accent-700">
                    <Info className="h-4 w-4 shrink-0 mt-0.5" />
                    <p>Every email will start with: Dear Rotarian &lt;Recipient Name&gt;</p>
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-sm font-semibold text-foreground">Message<span className="text-destructive ml-0.5">*</span><span className="text-muted-foreground font-normal ml-1">(max 10,000 characters)</span></Label>
                    <Textarea value={birthdayEmailMessage} onChange={(e) => setBirthdayEmailMessage(e.target.value)} placeholder="Enter birthday email message..." rows={6} maxLength={10000} disabled={!canManage} />
                    <p className="text-xs text-muted-foreground text-right">{birthdayEmailMessage.length}/10000</p>
                  </div>
                </div>
              )}
            </div>

            <div className="space-y-4 border rounded-lg p-4">
              <label className="flex items-center gap-3 cursor-pointer">
                <input type="checkbox" checked={isEnableAnniversaryEmail} onChange={(e) => setIsEnableAnniversaryEmail(e.target.checked)} disabled={!canManage} className="h-4 w-4 rounded border-border-button-default text-primary focus:ring-primary" />
                <span className="text-sm font-semibold">Enable Anniversary Email</span>
              </label>
              {isEnableAnniversaryEmail && (
                <div className="space-y-4 pl-7">
                  <div className="space-y-1.5">
                    <Label className="text-sm font-semibold text-foreground">Subject<span className="text-destructive ml-0.5">*</span></Label>
                    <Input value={anniversaryEmailSubject} onChange={(e) => setAnniversaryEmailSubject(e.target.value)} placeholder="Email subject" disabled={!canManage} />
                  </div>
                  <div className="flex gap-3 rounded-lg border border-accent-200 bg-background-secondary-default p-3 text-sm text-accent-700">
                    <Info className="h-4 w-4 shrink-0 mt-0.5" />
                    <p>Every email will start with: Dear Rotarian &lt;Recipient Name&gt;</p>
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-sm font-semibold text-foreground">Message<span className="text-destructive ml-0.5">*</span><span className="text-muted-foreground font-normal ml-1">(max 10,000 characters)</span></Label>
                    <Textarea value={anniversaryEmailMessage} onChange={(e) => setAnniversaryEmailMessage(e.target.value)} placeholder="Enter anniversary email message..." rows={6} maxLength={10000} disabled={!canManage} />
                    <p className="text-xs text-muted-foreground text-right">{anniversaryEmailMessage.length}/10000</p>
                  </div>
                </div>
              )}
            </div>
          </div>
        </Section>

        {canManage && (
          <div className="flex justify-end pb-8">
            <AgButton onClick={handleSave} disabled={saving}>{saving ? "Saving" : "Save settings"}</AgButton>
          </div>
        )}

        <SuccessAlert open={!!successMessage} title="Success" description={successMessage || ""} onOk={() => router.push(backTo)} />
        <ErrorAlert open={!!errorMessage} title="Error" description={errorMessage || ""} onOk={() => setErrorMessage(null)} />
      </AgPage>
    </DistrictAdminShell>
  );
}
