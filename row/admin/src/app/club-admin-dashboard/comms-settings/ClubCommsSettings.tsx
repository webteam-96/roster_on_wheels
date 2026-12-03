"use client";

/**
 * Club admin view of the N5 email settings in the AG design, all sections on one page: allowance and campaign
 * results, language, sender profile and domains, templates per language, bounces and opt-outs.
 * FORK of components/comms/CommsSettings.tsx + TemplatesSection.tsx + SenderSection.tsx (still used by district
 * admin; the district-only Governor's note and Foundation link are left out here). Same API calls, validation,
 * confirms and messages. Logic changes must be made in BOTH places.
 */

import { confirmDialog } from "@/lib/confirm";
import { useCallback, useEffect, useState } from "react";
import { RiAddLine, RiDeleteBinLine, RiEditLine, RiTranslate2 } from "@remixicon/react";
import { useFeatureLoadedOn } from "@/components/FeatureGate";
import RichTextEditor from "@/components/RichTextEditor";
import { AgBento, AgCard, AgPage, AgPill, AgProgress, AgSectionHead, AgTable, agTd, agTh } from "@/components/ag/AgUi";
import { AgHero, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { Button } from "@/components/base/buttons/button";
import { Checkbox } from "@/components/base/checkbox/checkbox";
import { Input, InputBase, TextField } from "@/components/base/input/input";
import { Label } from "@/components/base/input/label";
import { HintText } from "@/components/base/input/hint-text";
import { Select, SelectItem } from "@/components/base/select/select";
import { Skeleton } from "@/components/base/skeleton/skeleton";
import {
  addSenderDomain, deleteCommSuppression, deleteCommTemplate, deleteSenderDomain, getCommOptOuts, getCommSettings,
  getCommSuppressions, getCommTemplates, getCommUsage, getSenderDomains, machineTranslate, saveCommSettings,
  saveCommTemplate, verifySenderDomain,
  type CommOptOut, type CommSettings, type CommSuppression, type CommTemplate, type CommUsage, type SenderDomain,
} from "@/services/api";
import { appLocale } from "@/lib/appFormat";
import { CAMPAIGN_PLACEHOLDERS, SYSTEM_TEMPLATES, currentMonth, isGivingUrl, isLanguageCode, isTemplateKey, rate } from "@/lib/comms";
import { errorOf } from "@/components/comms/ui";
import { cx } from "@/utils/cx";

const SCOPE = "clubs" as const;
const date = (s: string | null) => (s ? new Date(s).toLocaleDateString(appLocale(), { day: "2-digit", month: "short", year: "numeric" }) : "-");
const num = (n: number) => n.toLocaleString(appLocale());

function Rows({ n = 3 }: { n?: number }) {
  return <div className="flex flex-col gap-2" aria-busy="true">{Array.from({ length: n }, (_, i) => <Skeleton key={i} className="h-10 rounded-lg" />)}</div>;
}

function Messages({ error, notice }: { error: string | null; notice: string | null }) {
  if (!error && !notice) return null;
  return (
    <div className="mt-3 flex flex-col gap-1">
      {error && <p role="alert" className="m-0 text-body-medium text-text-error-primary">{error}</p>}
      {notice && <p role="status" className="m-0 text-body-medium text-text-primary"><AgPill tone="good">Done</AgPill> <span className="ms-1">{notice}</span></p>}
    </div>
  );
}

/** Bottom-right action row of a section card. */
function Actions({ children }: { children: React.ReactNode }) {
  return <div className="mt-5 flex flex-wrap justify-end gap-2 border-t border-separator-border pt-4">{children}</div>;
}

export default function ClubCommsSettings({ id }: { id: number }) {
  const on = useFeatureLoadedOn("communication");
  const [settings, setSettings] = useState<CommSettings | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [usage, setUsage] = useState<CommUsage | null>(null);

  useEffect(() => {
    if (!on || !id) return;
    getCommSettings(SCOPE, id).then(setSettings).catch((e) => setError(errorOf(e, "Settings could not be loaded.")));
  }, [on, id]);

  if (!id) return null;

  return (
    <AgPage>
      <AgHero
        chips={<>
          <HeroChip>Club</HeroChip>
          {settings && <HeroChip dot="#4ADE80">Language: {settings.effectiveLanguage}</HeroChip>}
        </>}
        title="Email settings"
        lead="Allowance, templates in each language, your sender address, bounces and opt-outs for this club."
      >
        <HeroTile label="Sent" value={usage ? num(usage.used) : "-"} sub={usage ? `Mass emails in ${usage.month}` : "Mass emails this month"} />
        <HeroTile label="Left" value={usage ? (usage.remaining === null ? "Not limited" : num(usage.remaining)) : "-"}
          sub={usage ? (usage.allowance === null ? "No monthly limit" : `Of ${num(usage.allowance)} this month`) : "Monthly allowance"} />
        <HeroTile label="Language" value={settings ? settings.effectiveLanguage : "-"} sub={settings?.defaultLanguage ? "Set for this club" : "Default language"} />
        <HeroTile label="Sender" value={settings ? (settings.senderFromName || "Default") : "-"} sub={settings?.senderFromEmail || "ROW sender address"} />
      </AgHero>
      {error && <AgCard className="flex items-center gap-3"><AgPill tone="bad">Error</AgPill><p role="alert" className="m-0 text-body-medium">{error}</p></AgCard>}

      {!settings ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12" aria-busy="true" aria-label="Loading">
          <Skeleton className="h-[320px] rounded-2lg lg:col-span-8" />
          <Skeleton className="h-[320px] rounded-2lg lg:col-span-4" />
          <Skeleton className="h-[220px] rounded-2lg lg:col-span-12" />
        </div>
      ) : (
        <>
          <AgBento>
            <UsageSection id={id} onUsage={setUsage} />
            <LanguageSection id={id} settings={settings} onSaved={setSettings} />
          </AgBento>
          <SenderSection id={id} settings={settings} onSaved={setSettings} />
          <TemplatesSection id={id} defaultLanguage={settings.effectiveLanguage} />
          <BouncesSection id={id} />
        </>
      )}
    </AgPage>
  );
}

function UsageSection({ id, onUsage }: { id: number; onUsage: (u: CommUsage | null) => void }) {
  const [month, setMonth] = useState(currentMonth);
  const [usage, setUsage] = useState<CommUsage | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setUsage(null);
    setError(null);
    if (month) getCommUsage(SCOPE, id, month).then(setUsage).catch((e) => setError(errorOf(e, "Usage could not be loaded.")));
  }, [id, month]);
  useEffect(() => { onUsage(usage); }, [usage, onUsage]);

  const figures: [string, string][] = usage ? [
    ["Monthly allowance", usage.allowance === null ? "Not limited" : num(usage.allowance)],
    ["Sent this month", num(usage.used)],
    ["Left", usage.remaining === null ? "Not limited" : num(usage.remaining)],
  ] : [];

  return (
    <AgCard className="lg:col-span-8">
      <AgSectionHead
        title="Email allowance"
        hint={usage?.perMember
          ? `${usage.perMember} emails per member per month (${usage.members} members, edition ${usage.edition}). A mass email that needs more than what is left is not sent.`
          : "Mass emails sent this month and how they did."}
        action={<Input aria-label="Month" type="month" className="w-[180px]" value={month} onChange={setMonth} />}
      />
      {error && <p role="alert" className="m-0 mb-3 text-body-medium text-text-error-primary">{error}</p>}
      <div className="grid gap-4 sm:grid-cols-3">
        {usage
          ? figures.map(([label, value]) => (
            <div key={label} className="min-w-0">
              <div className="text-body-medium text-text-secondary">{label}</div>
              <div className="text-title-1-medium tabular-nums text-text-primary">{value}</div>
            </div>
          ))
          : [0, 1, 2].map((i) => <Skeleton key={i} className="h-14 rounded-lg" />)}
      </div>
      {usage && usage.allowance !== null && usage.allowance > 0 && (
        <div className="mt-4">
          <AgProgress value={(usage.used / usage.allowance) * 100} label="Share of the monthly allowance used" />
        </div>
      )}

      <h3 className="m-0 mb-3 mt-6 text-body-semibold text-text-primary">Mass emails this month</h3>
      {!usage ? (
        <Rows />
      ) : usage.campaigns.length === 0 ? (
        <p className="m-0 rounded-2lg bg-background-secondary-default p-4 text-body-regular text-text-secondary">
          No mass email was sent in this month. Results per email show here: sent, delivered, opened, clicked and bounced.
        </p>
      ) : (
        <AgTable label="Mass emails this month">
          <thead>
            <tr>
              <th className={agTh}>Subject</th>
              <th className={agTh}>Sent on</th>
              {["Sent", "Delivered", "Opened", "Clicked", "Bounced", "Skipped"].map((h) => <th key={h} className={cx(agTh, "text-end")}>{h}</th>)}
            </tr>
          </thead>
          <tbody>
            {usage.campaigns.map((c) => (
              <tr key={c.id}>
                <td className={cx(agTd, "max-w-[260px] truncate")} title={c.subject}>{c.subject}</td>
                <td className={cx(agTd, "whitespace-nowrap")}>{date(c.sentDate)}</td>
                <td className={cx(agTd, "text-end tabular-nums")}>{c.sent}</td>
                <td className={cx(agTd, "text-end tabular-nums")}>{c.delivered}</td>
                <td className={cx(agTd, "whitespace-nowrap text-end tabular-nums")}>{c.opened} ({rate(c.opened, c.sent)})</td>
                <td className={cx(agTd, "whitespace-nowrap text-end tabular-nums")}>{c.clicked} ({rate(c.clicked, c.sent)})</td>
                <td className={cx(agTd, "text-end tabular-nums")}>{c.bounced + c.complaints}</td>
                <td className={cx(agTd, "text-end tabular-nums")}>{c.skipped}</td>
              </tr>
            ))}
          </tbody>
        </AgTable>
      )}
    </AgCard>
  );
}

function LanguageSection({ id, settings, onSaved }: { id: number; settings: CommSettings; onSaved: (s: CommSettings) => void }) {
  const [form, setForm] = useState(settings);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const save = async () => {
    const lang = form.defaultLanguage?.trim() || null;
    if (lang && !isLanguageCode(lang)) return setError("Language must be one of en, fr, de, it, ja, ko, pt, es.");
    const giving = form.foundationGivingUrl?.trim() || null;
    if (giving && !isGivingUrl(giving)) return setError("The Foundation giving link must be a full https:// address.");
    setBusy(true); setError(null); setNotice(null);
    try {
      const saved = await saveCommSettings(SCOPE, id, { ...form, defaultLanguage: lang, foundationGivingUrl: giving });
      onSaved(saved);
      setForm(saved);
      setNotice("Saved.");
    } catch (e) {
      setError(errorOf(e, "The settings could not be saved."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AgCard className="flex flex-col lg:col-span-4">
      <AgSectionHead title="Language" hint="Members get templates in the language on their profile. Members without one get this language (blank: the district's language)." />
      <Input label="Language code" hint={`Now: ${settings.effectiveLanguage}. One of en, fr, de, it, ja, ko, pt, es.`} placeholder="en"
        className="max-w-[320px]" value={form.defaultLanguage ?? ""} onChange={(v) => setForm({ ...form, defaultLanguage: v })} />
      <Messages error={error} notice={notice} />
      <div className="mt-auto">
        <Actions><Button disabled={busy} onClick={save}>{busy ? "Saving" : "Save"}</Button></Actions>
      </div>
    </AgCard>
  );
}

const CHECKS: [keyof SenderDomain, string][] = [["ownershipOk", "Ownership"], ["spfOk", "SPF"], ["dkimOk", "DKIM"], ["dmarcOk", "DMARC"]];
const PLATFORM = "__platform"; // Select keys cannot be empty; maps to "" (platform address).

function SenderSection({ id, settings, onSaved }: { id: number; settings: CommSettings; onSaved: (s: CommSettings) => void }) {
  const [domains, setDomains] = useState<SenderDomain[] | null>(null);
  const [open, setOpen] = useState<number | null>(null);
  const [newDomain, setNewDomain] = useState("");
  const [selector, setSelector] = useState("");
  const [fromName, setFromName] = useState(settings.senderFromName ?? "");
  const [local, setLocal] = useState(settings.senderFromEmail?.split("@")[0] ?? "");
  const [fromDomain, setFromDomain] = useState(settings.senderFromEmail?.split("@")[1] ?? "");
  const [replyTo, setReplyTo] = useState(settings.senderReplyTo ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setDomains(await getSenderDomains(SCOPE, id));
    } catch (e) {
      setError(errorOf(e, "Sender domains could not be loaded."));
    }
  }, [id]);

  useEffect(() => { load(); }, [load]);

  const run = async (work: () => Promise<void>, done: string, failed: string) => {
    setBusy(true); setError(null); setNotice(null);
    try {
      await work();
      setNotice(done);
    } catch (e) {
      setError(errorOf(e, failed));
    } finally {
      setBusy(false);
    }
  };

  const checkDns = async (d: SenderDomain) => {
    setBusy(true); setError(null); setNotice(null);
    try {
      const r = await verifySenderDomain(SCOPE, id, d.id);
      setDomains((list) => list?.map((x) => (x.id === r.id ? r : x)) ?? null);
      if (r.verified) setNotice(`${r.domain} is verified.`);
      else setError("Not all records were found yet. DNS changes can take a few hours to show.");
    } catch (e) {
      setError(errorOf(e, "The DNS check failed."));
    } finally {
      setBusy(false);
    }
  };

  const verified = (domains ?? []).filter((d) => d.verified);

  const saveProfile = () => run(async () => {
    const senderFromEmail = local.trim() && fromDomain ? `${local.trim()}@${fromDomain}` : null;
    onSaved(await saveCommSettings(SCOPE, id, {
      ...settings, senderFromName: fromName.trim() || null, senderFromEmail, senderReplyTo: replyTo.trim() || null,
    }));
  }, "Sender profile saved.", "The sender profile could not be saved.");

  const domainOptions = [
    { id: PLATFORM, label: "Platform address" },
    ...verified.map((d) => ({ id: d.domain, label: d.domain })),
    ...(fromDomain && !verified.some((d) => d.domain === fromDomain) ? [{ id: fromDomain, label: `${fromDomain} (not verified)` }] : []),
  ];

  return (
    <AgBento>
      <AgCard className="lg:col-span-5">
        <AgSectionHead
          title="Sender profile"
          hint="Used for mass emails. The from address must be on one of your verified domains; until then mail goes out from the platform address with your from name. A from name typed on a mass email wins over this one."
        />
        <div className="grid gap-4">
          <Input label="From name" maxLength={100} value={fromName} onChange={setFromName} />
          <div className="flex flex-col gap-1.5">
            <Label>From address</Label>
            <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1.4fr)]">
              <Input aria-label="From address name part" placeholder="news" value={local} onChange={setLocal} />
              <span className="text-body-medium text-text-secondary">@</span>
              <Select aria-label="From address domain" className="col-span-2 w-full sm:col-span-1" selectedKey={fromDomain || PLATFORM}
                onSelectionChange={(k) => { if (k != null) setFromDomain(k === PLATFORM ? "" : String(k)); }}>
                {domainOptions.map((o) => <SelectItem key={o.id} id={o.id} textValue={o.label}>{o.label}</SelectItem>)}
              </Select>
            </div>
          </div>
          <Input label="Reply-to address" type="email" value={replyTo} onChange={setReplyTo} />
        </div>
        <Actions><Button disabled={busy} onClick={saveProfile}>Save sender profile</Button></Actions>
      </AgCard>

      <AgCard className="lg:col-span-7">
        <AgSectionHead title="Sender domains" hint="Add your domain, publish the DNS records shown for it, then press Check DNS. Only DNS is read." />
        <div className="flex flex-wrap items-end gap-3">
          <Input label="Domain" placeholder="yourclub.org" className="min-w-[200px] flex-[1_1_220px]" value={newDomain} onChange={setNewDomain} />
          <Input label="DKIM selector (optional)" placeholder="mail" className="min-w-[160px] flex-[1_1_160px]" value={selector} onChange={setSelector} />
          <Button leadingIcon={RiAddLine} disabled={busy || !newDomain.trim()}
            onClick={() => run(async () => {
              const d = await addSenderDomain(SCOPE, id, newDomain.trim(), selector.trim());
              setNewDomain(""); setSelector(""); setOpen(d.id);
              await load();
            }, "Domain added. Publish its DNS records, then check DNS.", "The domain could not be added.")}>
            Add domain
          </Button>
        </div>
        <Messages error={error} notice={notice} />

        <div className="mt-5">
          {domains === null ? (
            <Rows n={2} />
          ) : domains.length === 0 ? (
            <p className="m-0 rounded-2lg bg-background-secondary-default p-4 text-body-regular text-text-secondary">
              No sender domains yet. Until one passes all four checks, mass emails go out from the platform address.
            </p>
          ) : (
            <ul className="m-0 flex list-none flex-col p-0">
              {domains.map((d) => (
                <li key={d.id} className="border-t border-separator-border py-4 first:border-0 first:pt-0">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                    <span className="text-body-semibold text-text-primary">{d.domain}</span>
                    {CHECKS.map(([k, label]) => (
                      <AgPill key={k} tone={d[k] ? "good" : "neutral"}>{label}: {d[k] ? "passed" : "not found"}</AgPill>
                    ))}
                  </div>
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-caption-1-medium text-text-secondary">
                      {d.checkedAt ? `Checked ${new Date(d.checkedAt).toLocaleString(appLocale())}` : "Not checked yet"}
                    </span>
                    <span className="flex flex-wrap gap-2">
                      <Button variant="ghost" size="small" onClick={() => setOpen(open === d.id ? null : d.id)}>
                        {open === d.id ? "Hide records" : "DNS records"}
                      </Button>
                      <Button variant="secondary" size="small" disabled={busy}
                        onClick={async () => (await confirmDialog({ message: `Remove ${d.domain}?`, destructive: true })) && run(async () => {
                          await deleteSenderDomain(SCOPE, id, d.id);
                          await load();
                        }, "Domain removed.", "The domain could not be removed.")}>
                        Remove
                      </Button>
                      <Button size="small" disabled={busy} onClick={() => checkDns(d)}>Check DNS</Button>
                    </span>
                  </div>
                  {open === d.id && (
                    <div className="mt-3">
                      <AgTable label={`DNS records for ${d.domain}`}>
                        <thead>
                          <tr><th className={agTh}>Type</th><th className={agTh}>Host</th><th className={agTh}>Value</th><th className={agTh}>Why</th></tr>
                        </thead>
                        <tbody>
                          {d.records.map((r) => (
                            <tr key={r.host + r.value} className="align-top">
                              <td className={agTd}>{r.type}</td>
                              <td className={cx(agTd, "break-all font-mono text-caption-1-medium")}>{r.host}</td>
                              <td className={cx(agTd, "break-all font-mono text-caption-1-medium")}>{r.value}</td>
                              <td className={cx(agTd, "text-text-secondary")}>{r.purpose}</td>
                            </tr>
                          ))}
                        </tbody>
                      </AgTable>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </AgCard>
    </AgBento>
  );
}

interface Draft { templateKey: string; language: string; subject: string; bodyHtml: string; reviewed: boolean; }
const EMPTY_DRAFT: Draft = { templateKey: "", language: "", subject: "", bodyHtml: "", reviewed: true };

function TemplatesSection({ id, defaultLanguage }: { id: number; defaultLanguage: string }) {
  const [rows, setRows] = useState<CommTemplate[] | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [translateFrom, setTranslateFrom] = useState<CommTemplate | null>(null);
  const [target, setTarget] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setRows(await getCommTemplates(SCOPE, id));
    } catch (e) {
      setError(errorOf(e, "Templates could not be loaded."));
    }
  }, [id]);

  useEffect(() => { load(); }, [load]);

  const save = async () => {
    if (!draft) return;
    const key = draft.templateKey.trim().toLowerCase();
    if (!isTemplateKey(key)) return setError("Key: lower-case letters, digits, '-' or '_'.");
    if (!isLanguageCode(draft.language.trim())) return setError("Language must be one of en, fr, de, it, ja, ko, pt, es.");
    setBusy(true); setError(null); setNotice(null);
    try {
      await saveCommTemplate(SCOPE, id, { ...draft, templateKey: key, language: draft.language.trim() });
      setNotice("Template saved.");
      setDraft(null);
      await load();
    } catch (e) {
      setError(errorOf(e, "The template could not be saved."));
    } finally {
      setBusy(false);
    }
  };

  const remove = async (t: CommTemplate) => {
    if (!(await confirmDialog({ message: `Delete the ${t.language} version of "${t.templateKey}"?`, destructive: true }))) return;
    setBusy(true); setError(null); setNotice(null);
    try {
      await deleteCommTemplate(SCOPE, id, t.id);
      setNotice("Template deleted.");
      await load();
    } catch (e) {
      setError(errorOf(e, "The template could not be deleted."));
    } finally {
      setBusy(false);
    }
  };

  const translate = async () => {
    if (!translateFrom || !isLanguageCode(target.trim())) return setError("Enter a language to translate into: fr, de, it, ja, ko, pt or es.");
    setBusy(true); setError(null); setNotice(null);
    try {
      const [subject, bodyHtml] = await machineTranslate(target.trim(), [translateFrom.subject, translateFrom.bodyHtml]);
      setDraft({ templateKey: translateFrom.templateKey, language: target.trim(), subject, bodyHtml, reviewed: false });
      setTranslateFrom(null);
      setNotice("Machine translation ready below. Check it, then save. It stays marked beta until you tick Reviewed.");
    } catch {
      setError("Machine translation is not available right now.");
    } finally {
      setBusy(false);
    }
  };

  const hint = SYSTEM_TEMPLATES.find((s) => s.key === draft?.templateKey.trim())?.placeholders ?? CAMPAIGN_PLACEHOLDERS;

  return (
    <AgCard>
      <AgSectionHead
        title="Templates"
        hint={`One version per language. Each member gets the version in their own language, else the ${defaultLanguage} version. The keys birthday, anniversary and meeting_reminder are used by greetings and the meeting reminder; any other key can be picked when you compose a mass email.`}
        action={<Button leadingIcon={RiAddLine} onClick={() => { setDraft({ ...EMPTY_DRAFT, language: defaultLanguage }); setError(null); }}>New template</Button>}
      />
      <Messages error={error} notice={notice} />

      {translateFrom && (
        <div className="mt-4 rounded-2lg bg-background-secondary-default p-4">
          <p className="m-0 text-body-medium text-text-primary">
            Machine translate <strong>{translateFrom.templateKey}</strong> ({translateFrom.language}) into:
          </p>
          <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
            <Input aria-label="Target language code" placeholder="es" className="me-auto w-[140px]" value={target} onChange={setTarget} />
            <Button variant="secondary" onClick={() => setTranslateFrom(null)}>Cancel</Button>
            <Button disabled={busy} onClick={translate}>Translate</Button>
          </div>
        </div>
      )}

      {draft && (
        <div className="mt-4 rounded-2lg border border-separator-border p-5">
          <h3 className="m-0 text-body-semibold text-text-primary">
            {rows?.some((r) => r.templateKey === draft.templateKey && r.language === draft.language) ? "Edit template" : "New template"}
          </h3>
          <div className="mt-4 grid gap-4 sm:grid-cols-12">
            <TextField className="flex flex-col gap-1.5 sm:col-span-9" value={draft.templateKey} onChange={(v) => setDraft({ ...draft, templateKey: v })}>
              <Label>Key</Label>
              <InputBase list="club-comms-template-keys" placeholder="birthday or newsletter-october" />
            </TextField>
            <datalist id="club-comms-template-keys">
              {SYSTEM_TEMPLATES.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
            </datalist>
            <Input label="Language" placeholder="en" className="sm:col-span-3" value={draft.language} onChange={(v) => setDraft({ ...draft, language: v })} />
            <Input label="Subject" maxLength={300} className="sm:col-span-12" value={draft.subject} onChange={(v) => setDraft({ ...draft, subject: v })} />
            <div className="flex flex-col gap-1.5 sm:col-span-12">
              <Label>Body</Label>
              <RichTextEditor value={draft.bodyHtml} onChange={(v) => setDraft({ ...draft, bodyHtml: v })} height={220} />
              <HintText>Placeholders: {hint}</HintText>
            </div>
            <Checkbox className="sm:col-span-12" isSelected={draft.reviewed} onChange={(v) => setDraft({ ...draft, reviewed: v })}>
              Reviewed by a person (unticked versions are shown as beta)
            </Checkbox>
          </div>
          <Actions>
            <Button variant="secondary" onClick={() => setDraft(null)}>Cancel</Button>
            <Button disabled={busy} onClick={save}>Save template</Button>
          </Actions>
        </div>
      )}

      <div className="mt-4">
        {rows === null ? (
          <Rows n={4} />
        ) : rows.length === 0 ? (
          <p className="m-0 rounded-2lg bg-background-secondary-default p-4 text-body-regular text-text-secondary">
            No templates yet. Greetings and reminders use their standard text until you add one.
          </p>
        ) : (
          <AgTable label="Templates">
            <thead>
              <tr>
                <th className={agTh}>Key</th>
                <th className={agTh}>Language</th>
                <th className={agTh}>Subject</th>
                <th className={agTh}>State</th>
                <th className={agTh}><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {rows.map((t) => (
                <tr key={t.id}>
                  <td className={cx(agTd, "font-medium")}>{t.templateKey}</td>
                  <td className={agTd}>{t.language}</td>
                  <td className={cx(agTd, "max-w-[360px] truncate")} title={t.subject}>{t.subject}</td>
                  <td className={cx(agTd, "whitespace-nowrap")}>
                    {t.reviewed ? <AgPill tone="good">Reviewed</AgPill> : <AgPill tone="warn">Beta: machine translated</AgPill>}
                  </td>
                  <td className={cx(agTd, "whitespace-nowrap text-end")}>
                    <Button variant="ghost" size="small" iconOnly leadingIcon={RiEditLine} aria-label={`Edit ${t.templateKey} (${t.language})`}
                      onClick={() => { setDraft({ ...t }); setError(null); }} />
                    <Button variant="ghost" size="small" iconOnly leadingIcon={RiTranslate2} aria-label={`Translate ${t.templateKey} (${t.language})`}
                      onClick={() => { setTranslateFrom(t); setTarget(""); }} />
                    <Button variant="ghost" size="small" iconOnly leadingIcon={RiDeleteBinLine} aria-label={`Delete ${t.templateKey} (${t.language})`}
                      disabled={busy} onClick={() => remove(t)} />
                  </td>
                </tr>
              ))}
            </tbody>
          </AgTable>
        )}
      </div>
    </AgCard>
  );
}

const REASONS: Record<string, string> = {
  hard_bounce: "Bounced", invalid: "Invalid address", blocked: "Blocked by the provider", complaint: "Marked as spam", unsubscribed: "Unsubscribed at the provider",
};

function BouncesSection({ id }: { id: number }) {
  const [suppressions, setSuppressions] = useState<CommSuppression[] | null>(null);
  const [optOuts, setOptOuts] = useState<CommOptOut[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(() => {
    getCommSuppressions(SCOPE, id).then(setSuppressions).catch((e) => setError(errorOf(e, "Bounces could not be loaded.")));
    getCommOptOuts(SCOPE, id).then(setOptOuts).catch((e) => setError(errorOf(e, "Opt-outs could not be loaded.")));
  }, [id]);

  useEffect(() => { load(); }, [load]);

  const lift = async (s: CommSuppression) => {
    if (!(await confirmDialog({ message: `Send to ${s.email} again? Only do this when the address works again.` }))) return;
    setError(null); setNotice(null);
    try {
      await deleteCommSuppression(SCOPE, id, s.id);
      setNotice("The address will receive mass emails again.");
      load();
    } catch (e) {
      setError(errorOf(e, "The address could not be released."));
    }
  };

  return (
    <AgBento>
      <AgCard className="lg:col-span-6">
        <AgSectionHead title="Suppressed addresses" hint="Addresses that bounced or reported spam. Mass emails skip them automatically."
          action={suppressions && <AgPill>{suppressions.length}</AgPill>} />
        <Messages error={error} notice={notice} />
        {!suppressions ? (
          <Rows />
        ) : suppressions.length === 0 ? (
          <p className="m-0 rounded-2lg bg-background-secondary-default p-4 text-body-regular text-text-secondary">No suppressed addresses.</p>
        ) : (
          <AgTable label="Suppressed addresses">
            <tbody>
              {suppressions.map((s) => (
                <tr key={s.id}>
                  <td className={cx(agTd, "min-w-[200px] break-all")}>{s.email}</td>
                  <td className={cx(agTd, "whitespace-nowrap")}><AgPill tone={s.reason === "complaint" ? "bad" : "warn"}>{REASONS[s.reason] ?? s.reason}</AgPill></td>
                  <td className={cx(agTd, "whitespace-nowrap text-text-secondary")}>{date(s.createdDate)}</td>
                  <td className={cx(agTd, "text-end")}>
                    <Button variant="secondary" size="small" onClick={() => lift(s)}>Send again</Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </AgTable>
        )}
      </AgCard>

      <AgCard className="lg:col-span-6">
        <AgSectionHead title="Members who opted out" hint="Members choose this themselves, from the unsubscribe link or in the app."
          action={optOuts && <AgPill>{optOuts.length}</AgPill>} />
        {!optOuts ? (
          <Rows />
        ) : optOuts.length === 0 ? (
          <p className="m-0 rounded-2lg bg-background-secondary-default p-4 text-body-regular text-text-secondary">Nobody has opted out.</p>
        ) : (
          <AgTable label="Members who opted out">
            <tbody>
              {optOuts.map((o) => (
                <tr key={`${o.memberId}-${o.channel}`}>
                  <td className={agTd}>{o.memberName ?? `Member ${o.memberId}`}</td>
                  <td className={cx(agTd, "whitespace-nowrap")}><AgPill tone="info">{o.channel === "email" ? "Email" : "App notifications"}</AgPill></td>
                  <td className={cx(agTd, "whitespace-nowrap text-text-secondary")}>{date(o.changedAtUtc)}</td>
                  <td className={cx(agTd, "whitespace-nowrap text-text-secondary")}>{o.source === "unsubscribe_link" ? "Unsubscribe link" : "App"}</td>
                </tr>
              ))}
            </tbody>
          </AgTable>
        )}
      </AgCard>
    </AgBento>
  );
}
