"use client";

import { useState, useEffect, useMemo } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { useRouter } from "@/lib/curtainRouter";
import { getClub, getGreetingSettings, updateGreetingSettings } from "@/services/api";
import { UpdateGreetingSettingsRequest } from "@/types/greeting";
import { Button, Input, Label, Switch, Textarea } from "@/components/sa/SaUi";
import { AgCard, AgSectionHead } from "@/components/ag/AgUi";
import { SaBack, SaFormHeader } from "@/components/sa/SaModuleKit";
import SuccessAlert from "@/components/SuccessAlert";
import ErrorAlert from "@/components/ErrorAlert";
import { Info } from "@/components/icons";
import Link from "next/link";
import ClubAdminShell from "@/components/v2/ClubAdminShell";
import { useSyncClubIdFromUrl } from "@/hooks/useSyncClubIdFromUrl";
import { useAuth } from "@/contexts/AuthContext";
import { clubYearRights, canEditYearless, isCurrentYearSelected, heldYearLabels } from "@/lib/adminYears";
import { useRotaryYears } from "@/hooks/useRotaryYears";
import ViewOnlyBadge from "@/components/ViewOnlyBadge";
import GreetingPauseNotice from "@/components/GreetingPauseNotice";
import { ListPageSkeleton } from "@/components/row/AppKit";

export default function GreetingsSettingsPage() {
  useSyncClubIdFromUrl();
  const params = useParams();
  const router = useRouter();
  const clubId = Number(params.id);
  const searchParams = useSearchParams();
  // Return target for Back / post-save — honors ?returnTo= (e.g. the Communication
  // tab's "Edit messages" link); falls back to the legacy club dashboard hub.
  const backTo = searchParams.get("returnTo") || `/clubs/${clubId}/dashboard`;
  const { isSuperAdmin, isAdmin, user } = useAuth();
  // Greeting settings carry NO Rotary year — they govern what goes out from now
  // on, so changing them needs CURRENT-year rights.
  const { years, currentYearId } = useRotaryYears();
  const yearRights = useMemo(() => clubYearRights(user?.scopedRoles, clubId), [user?.scopedRoles, clubId]);
  // ⚠️ AND the picker: greeting settings have no Rotary year, so the year-less
  // rule alone left Save on screen while a past year was selected — which
  // reads as the year rule having failed. Nothing else on the page changes.
  // searchParams is already declared above, so no second hook is added.
  const selectedYearId = Number(searchParams.get("yearId") ?? "") || 0;
  // The badge on these screens names the CURRENT year, not the member's own
  // years — those do not help here, because only a current-year admin can
  // ever change this data.
  const currentYearLabel = years.find((y) => y.isCurrent)?.yearLabel ?? "";
  const canManage = (isSuperAdmin || isAdmin)
    && canEditYearless(yearRights, currentYearId, isSuperAdmin)
    && isCurrentYearSelected(selectedYearId, currentYearId, yearRights);
  const editableYears = heldYearLabels(yearRights, years.map((y) => ({ id: y.id, label: y.yearLabel })));

  const [clubName, setClubName] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [birthdayGreeting, setBirthdayGreeting] = useState("");
  const [isEnableBirthdayNotification, setIsEnableBirthdayNotification] = useState(false);
  const [anniversaryGreeting, setAnniversaryGreeting] = useState("");
  const [isEnableAnniversaryNotification, setIsEnableAnniversaryNotification] = useState(false);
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
        const [club, settings] = await Promise.all([
          getClub(clubId),
          getGreetingSettings(clubId),
        ]);
        setClubName(club.clubName);
        setPauseInfo({ paused: !!settings.isGreetingPaused, reviewedYear: settings.greetingReviewedYearLabel || null, currentYear: settings.currentYearLabel || null });
        setBirthdayGreeting(settings.birthdayGreeting || "");
        setIsEnableBirthdayNotification(settings.isEnableBirthdayNotification);
        setAnniversaryGreeting(settings.anniversaryGreeting || "");
        setIsEnableAnniversaryNotification(settings.isEnableAnniversaryNotification);
        setIsEnableBirthdayEmail(settings.isEnableBirthdayEmail);
        setBirthdayEmailFrom(settings.birthdayEmailFrom || "");
        setBirthdayEmailSubject(settings.birthdayEmailSubject || "");
        setBirthdayEmailMessage(settings.birthdayEmailMessage || "");
        setIsEnableAnniversaryEmail(settings.isEnableAnniversaryEmail);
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
  }, [clubId]);

  const handleSave = async () => {
    // Validation: mandatory fields when checkboxes are enabled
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
      const data: UpdateGreetingSettingsRequest = {
        birthdayGreeting: birthdayGreeting.trim() || null,
        isEnableBirthdayNotification,
        anniversaryGreeting: anniversaryGreeting.trim() || null,
        isEnableAnniversaryNotification,
        isEnableBirthdayEmail,
        birthdayEmailFrom: birthdayEmailFrom.trim() || null,
        birthdayEmailSubject: birthdayEmailSubject.trim() || null,
        birthdayEmailMessage: birthdayEmailMessage.trim() || null,
        isEnableAnniversaryEmail,
        anniversaryEmailFrom: anniversaryEmailFrom.trim() || null,
        anniversaryEmailSubject: anniversaryEmailSubject.trim() || null,
        anniversaryEmailMessage: anniversaryEmailMessage.trim() || null,
      };
      await updateGreetingSettings(clubId, data);
      setSuccessMessage("Greeting settings saved successfully.");
      setTimeout(() => router.push(backTo), 2000);
    } catch (err: any) {
      setErrorMessage(err?.response?.data?.message || err?.response?.data || "Failed to save greeting settings.");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <ClubAdminShell pageTitle="Greetings Settings" activeNavHref="/club-admin-dashboard/communication">
        <div className="flex items-center justify-center py-20">
          <ListPageSkeleton />
        </div>
      </ClubAdminShell>
    );
  }

  const counter = (n: number, max: number) => <span className="text-caption-1-regular tabular-nums text-text-tertiary">{n.toLocaleString()}/{max.toLocaleString()}</span>;
  const toggle = (id: string, label: string, hint: string, checked: boolean, set: (v: boolean) => void) => (
    <div className="flex items-start justify-between gap-4">
      <div className="min-w-0">
        <Label htmlFor={id}>{label}</Label>
        <p className="m-0 mt-0.5 text-body-regular text-text-secondary">{hint}</p>
      </div>
      <Switch id={id} aria-label={label} checked={checked} onCheckedChange={set} disabled={!canManage} />
    </div>
  );
  const pushBlock = (kind: "Birthday" | "Anniversary", on: boolean, setOn: (v: boolean) => void, text: string, setText: (v: string) => void) => (
    <div className="flex flex-col gap-4 rounded-2lg border border-separator-border p-5">
      {toggle(`push-${kind}`, `${kind} notification`, `Sends an in-app greeting on each member's ${kind.toLowerCase()}.`, on, setOn)}
      {on && (
        <div className="flex flex-col gap-1.5">
          <div className="flex items-end justify-between gap-2">
            <Label>{kind} greeting<span className="text-text-error-primary">*</span></Label>
            {counter(text.length, 700)}
          </div>
          <Textarea value={text} onChange={(e) => setText(e.target.value)} placeholder={`Enter the ${kind.toLowerCase()} greeting`} rows={4} maxLength={700} disabled={!canManage} />
          <p className="m-0 text-caption-1-regular text-text-tertiary">Any language.</p>
        </div>
      )}
    </div>
  );
  const emailBlock = (kind: "Birthday" | "Anniversary", on: boolean, setOn: (v: boolean) => void, subject: string, setSubject: (v: string) => void, msg: string, setMsg: (v: string) => void) => (
    <div className="flex flex-col gap-4 rounded-2lg border border-separator-border p-5">
      {toggle(`email-${kind}`, `${kind} email`, `Emails members on their ${kind.toLowerCase()}.`, on, setOn)}
      {on && (
        <>
          <div className="flex flex-col gap-1.5">
            <Label>Subject<span className="text-text-error-primary">*</span></Label>
            <Input value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Email subject" disabled={!canManage} />
          </div>
          <div className="flex flex-col gap-1.5">
            <div className="flex items-end justify-between gap-2">
              <Label>Message<span className="text-text-error-primary">*</span></Label>
              {counter(msg.length, 10000)}
            </div>
            <Textarea value={msg} onChange={(e) => setMsg(e.target.value)} placeholder={`Enter the ${kind.toLowerCase()} email message`} rows={6} maxLength={10000} disabled={!canManage} />
            <p className="m-0 flex items-start gap-1.5 text-caption-1-regular text-text-tertiary">
              <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden />Every email starts with: Dear Rotarian &lt;Recipient Name&gt;
            </p>
          </div>
        </>
      )}
    </div>
  );

  return (
    <ClubAdminShell pageTitle="Greetings Settings" pageSubtitle={clubName} activeNavHref="/club-admin-dashboard/communication">
      <div className="mx-auto flex max-w-[1100px] flex-col gap-6">
        <SaFormHeader
          back={<SaBack href={backTo} label="Back" />}
          title="Greetings"
          lead={<>Birthday and anniversary greetings that {clubName || "the club"} sends to its members, in the app and by email.</>}
          actions={!canManage ? <ViewOnlyBadge currentYearOnly={currentYearLabel} /> : undefined}
        />

        <GreetingPauseNotice paused={pauseInfo.paused} reviewedYear={pauseInfo.reviewedYear} currentYear={pauseInfo.currentYear} />

        <AgCard>
          <AgSectionHead title="In-app notifications" hint="Shown in the member app on the day" />
          <div className="grid gap-4 lg:grid-cols-2">
            {pushBlock("Birthday", isEnableBirthdayNotification, setIsEnableBirthdayNotification, birthdayGreeting, setBirthdayGreeting)}
            {pushBlock("Anniversary", isEnableAnniversaryNotification, setIsEnableAnniversaryNotification, anniversaryGreeting, setAnniversaryGreeting)}
          </div>
        </AgCard>

        <AgCard>
          <AgSectionHead title="Emails" hint="Sent to the member's email address" />
          <div className="grid gap-4 lg:grid-cols-2">
            {emailBlock("Birthday", isEnableBirthdayEmail, setIsEnableBirthdayEmail, birthdayEmailSubject, setBirthdayEmailSubject, birthdayEmailMessage, setBirthdayEmailMessage)}
            {emailBlock("Anniversary", isEnableAnniversaryEmail, setIsEnableAnniversaryEmail, anniversaryEmailSubject, setAnniversaryEmailSubject, anniversaryEmailMessage, setAnniversaryEmailMessage)}
          </div>
        </AgCard>

        {canManage && (
          <div className="flex flex-wrap justify-end gap-2 pb-8">
            <Button variant="outline" asChild><Link href={backTo}>Cancel</Link></Button>
            <Button onClick={handleSave} disabled={saving}>{saving ? "Saving..." : "Save settings"}</Button>
          </div>
        )}

        <SuccessAlert open={!!successMessage} title="Success" description={successMessage || ""} onOk={() => router.push(backTo)} />
        <ErrorAlert open={!!errorMessage} title="Error" description={errorMessage || ""} onOk={() => setErrorMessage(null)} />
      </div>
    </ClubAdminShell>
  );
}
