"use client";

/**
 * District Admin › Escalation alerts in the AG design: a fork of components/escalation/EscalationPanel (same API calls,
 * same validation, same save) so the shared panel stays as it is for its other callers.
 */

import { useEffect, useState } from "react";
import { useFeatureLoadedOn } from "@/components/FeatureGate";
import { fmtDate } from "@/components/dashboard/formatters";
import { apiMessage } from "@/components/membership/FoundationDesignationsCard";
import { AgCard, AgError, AgPage, AgPill, AgSectionHead, AgTable, agTd, agTh, type AgTone } from "@/components/ag/AgUi";
import { AgHero, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { FieldSelect } from "@/app/club-admin-dashboard/volunteers/boardFields";
import { Button } from "@/components/base/buttons/button";
import { Input } from "@/components/base/input/input";
import { Skeleton } from "@/components/base/skeleton/skeleton";
import { EMAIL_STATUS_LABELS, ESCALATION_FEATURE, MAX_DELAY_DAYS, MAX_SHORTFALL, RULE_LABELS, parseWhole } from "@/lib/escalation";
import { monthLabel } from "@/lib/meetingCompliance";
import {
  getEscalationAlerts, getEscalationSettings, saveEscalationSettings,
  type EscalationAlert, type EscalationRule, type EscalationSettings,
} from "@/services/api";

const TARGET_TEXT = { "": "Off", red: "Red clubs", amber: "Amber or red" } as const;

export default function DistrictEscalation({ districtId }: { districtId: number }) {
  const on = useFeatureLoadedOn(ESCALATION_FEATURE);
  const [settings, setSettings] = useState<EscalationSettings | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!on || !(districtId > 0)) return;
    let live = true;
    getEscalationSettings(districtId)
      .then((s) => live && setSettings(s))
      .catch((err) => live && setError(apiMessage(err, "Could not load the escalation rules.")));
    return () => { live = false; };
  }, [on, districtId]);

  const s = settings;
  return (
    <AgPage>
      <AgHero
        chips={<><HeroChip>District</HeroChip><HeroChip dot={s ? "#4ADE80" : undefined}>Checked every morning</HeroChip></>}
        title="Escalation Alerts"
        lead="A club that misses a rule alerts its president, then its Assistant Governor, then the District Governor."
      >
        <HeroTile label="Target rule" value={s ? TARGET_TEXT[s.targetStatus ?? ""] : "-"} sub="From the target dashboard" />
        <HeroTile label="Meetings rule" value={s ? (s.meetingShortfall == null ? "Off" : `${s.meetingShortfall} missed`) : "-"} sub="In a finished month" />
        <HeroTile label="Assistant Governor" value={s ? `${s.agDelayDays} days` : "-"} sub="After the president" />
        <HeroTile label="District Governor" value={s ? `${s.dgDelayDays} days` : "-"} sub="After the Assistant Governor" />
      </AgHero>
      {error && <AgError message={error} />}
      {on && districtId > 0 && (
        <>
          <Rules districtId={districtId} settings={settings} onSaved={setSettings} />
          <AlertLog districtId={districtId} />
        </>
      )}
    </AgPage>
  );
}

function Rules({ districtId, settings, onSaved }: { districtId: number; settings: EscalationSettings | null; onSaved: (s: EscalationSettings) => void }) {
  const [target, setTarget] = useState<"" | "red" | "amber">("");
  const [shortfall, setShortfall] = useState("");
  const [agDelay, setAgDelay] = useState("");
  const [dgDelay, setDgDelay] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (!settings) return;
    setTarget(settings.targetStatus ?? "");
    setShortfall(settings.meetingShortfall == null ? "" : String(settings.meetingShortfall));
    setAgDelay(String(settings.agDelayDays));
    setDgDelay(String(settings.dgDelayDays));
  }, [settings]);

  const meetings = shortfall.trim() === "" ? null : parseWhole(shortfall, 1, MAX_SHORTFALL);
  const ag = parseWhole(agDelay, 1, MAX_DELAY_DAYS);
  const dg = parseWhole(dgDelay, 1, MAX_DELAY_DAYS);
  const valid = (shortfall.trim() === "" || meetings !== null) && ag !== null && dg !== null;
  const edit = (set: (v: string) => void) => (v: string) => { set(v); setSaved(false); };

  const save = async () => {
    if (!valid || ag === null || dg === null) return;
    setBusy(true);
    setError(null);
    setSaved(false);
    try {
      onSaved(await saveEscalationSettings(districtId, { targetStatus: target || null, meetingShortfall: meetings, agDelayDays: ag, dgDelayDays: dg }));
      setSaved(true);
    } catch (err) {
      setError(apiMessage(err, "Could not save the escalation rules."));
    } finally {
      setBusy(false);
    }
  };

  const steps = [
    { who: "Club president", when: "The morning the rule is missed" },
    { who: "Assistant Governor", when: ag !== null ? `${ag} days later if the club has not caught up` : "After the first delay" },
    { who: "District Governor", when: dg !== null ? `${dg} days after that` : "After the second delay" },
  ];

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <AgCard className="lg:col-span-2">
        <AgSectionHead title="Rules" hint="Each alert goes once per club, rule and month, by email and in the app." />
        {!settings ? (
          <div className="grid gap-4 sm:grid-cols-2" aria-busy="true">
            {Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-16 rounded-lg" />)}
          </div>
        ) : (
          <>
            <div className="grid gap-x-4 gap-y-5 sm:grid-cols-2">
              <FieldSelect
                label="Targets"
                value={target}
                onChange={(v) => { setTarget(v as "" | "red" | "amber"); setSaved(false); }}
                options={[
                  { value: "", label: "Off" },
                  { value: "red", label: "Alert when a club is red on the target dashboard" },
                  { value: "amber", label: "Alert when a club is amber or red" },
                ]}
                hint={target && !settings.targetRuleActive ? "This rule runs once Live target dashboard is switched on in Settings, Features." : undefined}
              />
              <Input
                label="Meetings missed in a month"
                inputMode="numeric"
                placeholder="Off"
                value={shortfall}
                isInvalid={shortfall.trim() !== "" && meetings === null}
                onChange={edit(setShortfall)}
                hint={meetings !== null && !settings.meetingRuleActive
                  ? "This rule runs once Meetings is switched on in Settings, Features."
                  : "At least this many meetings fewer than the club's meeting rule. Empty for no meeting alerts."}
              />
              <Input label="Days before the Assistant Governor is alerted" inputMode="numeric" value={agDelay} isInvalid={ag === null} onChange={edit(setAgDelay)} />
              <Input label="Days after that before the District Governor is alerted" inputMode="numeric" value={dgDelay} isInvalid={dg === null} onChange={edit(setDgDelay)} />
            </div>
            {!valid && (
              <p className="m-0 mt-4 text-body-regular text-text-error-primary" role="alert">
                Meetings missed is a whole number from 1 to {MAX_SHORTFALL}; delays are whole days from 1 to {MAX_DELAY_DAYS}.
              </p>
            )}
            {error && <div className="mt-4"><AgError message={error} /></div>}
            <div className="mt-6 flex flex-wrap items-center justify-end gap-3 border-t border-separator-border pt-4">
              {saved && <span className="text-body-regular text-text-secondary" role="status">Saved.</span>}
              <Button type="button" onClick={save} disabled={busy || !valid}>Save rules</Button>
            </div>
          </>
        )}
      </AgCard>
      <AgCard>
        <AgSectionHead title="Who hears about it" hint="The order an alert climbs while a club stays behind." />
        <ol className="m-0 flex list-none flex-col gap-0 p-0">
          {steps.map((st, i) => (
            <li key={st.who} className="flex gap-3">
              <div className="flex flex-col items-center">
                <span className="flex size-7 shrink-0 items-center justify-center rounded-full border border-border-button-default text-caption-1-medium tabular-nums text-text-primary">{i + 1}</span>
                {i < steps.length - 1 && <span aria-hidden className="w-px flex-1 bg-separator-border" />}
              </div>
              <div className="pb-5">
                <p className="m-0 text-body-medium text-text-primary">{st.who}</p>
                <p className="m-0 mt-0.5 text-body-regular text-text-secondary">{st.when}</p>
              </div>
            </li>
          ))}
        </ol>
      </AgCard>
    </div>
  );
}

const levelTone = (level: number): AgTone => (level >= 3 ? "bad" : level === 2 ? "warn" : "info");

function AlertLog({ districtId }: { districtId: number }) {
  const [rule, setRule] = useState<EscalationRule | "">("");
  const [rows, setRows] = useState<EscalationAlert[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    setRows(null);
    setError(null);
    getEscalationAlerts(districtId, rule)
      .then((r) => live && setRows(r))
      .catch((err) => live && setError(apiMessage(err, "Could not load the alert log.")));
    return () => { live = false; };
  }, [districtId, rule]);

  return (
    <AgCard>
      <AgSectionHead
        title="Alert log"
        hint={rows ? `${rows.length} ${rows.length === 1 ? "alert" : "alerts"} sent` : "Every alert sent: who, when, why and at which level"}
        action={
          <FieldSelect aria-label="Show" value={rule} onChange={(v) => setRule(v as EscalationRule | "")}
            className="w-56" options={[
              { value: "", label: "All rules" },
              { value: "target", label: RULE_LABELS.target },
              { value: "meetings", label: RULE_LABELS.meetings },
            ]} />
        }
      />
      {error && <AgError message={error} />}
      {rows === null ? (
        !error && <div className="flex flex-col gap-2">{Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-10 rounded-lg" />)}</div>
      ) : rows.length === 0 ? (
        <div className="rounded-2lg border border-dashed border-border-button-default px-6 py-10 text-center">
          <p className="m-0 text-headline-medium text-text-primary">No alerts yet</p>
          <p className="m-0 mx-auto mt-1 max-w-md text-body-regular text-text-secondary">
            Alerts appear here once a rule is set above and a club misses it. The check runs every morning.
          </p>
        </div>
      ) : (
        <AgTable label="Escalation alerts">
          <thead>
            <tr>
              <th className={agTh}>Sent</th><th className={agTh}>Club</th><th className={agTh}>Rule</th><th className={agTh}>Level</th>
              <th className={agTh}>Recipient</th><th className={agTh}>Email</th><th className={agTh}>Why</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((a) => (
              <tr key={a.id}>
                <td className={`${agTd} whitespace-nowrap tabular-nums text-text-secondary`}>{fmtDate(a.createdDate)}</td>
                <td className={`${agTd} whitespace-nowrap`}>{a.clubName ?? `Club ${a.clubId}`}</td>
                <td className={`${agTd} whitespace-nowrap`}>{RULE_LABELS[a.rule]}, {monthLabel(a.period)}</td>
                <td className={`${agTd} whitespace-nowrap`}><AgPill tone={levelTone(a.level)}>{a.level}. {a.role}</AgPill></td>
                <td className={agTd}>{a.recipientName ?? "Nobody"}</td>
                <td className={`${agTd} text-text-secondary`}>{EMAIL_STATUS_LABELS[a.emailStatus] ?? a.emailStatus}</td>
                <td className={`${agTd} min-w-64 text-text-secondary`}>{a.reason}</td>
              </tr>
            ))}
          </tbody>
        </AgTable>
      )}
    </AgCard>
  );
}
