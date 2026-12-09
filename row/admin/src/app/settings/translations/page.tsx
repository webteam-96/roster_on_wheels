"use client";

import HeroTabs from "@/components/ag/HeroTabs";
import { SYSTEM_TABS } from "@/components/superadmin/superAdminNav";
import { AgCard, AgSectionHead } from "@/components/ag/AgUi";
import { SaEmpty, SaHeader } from "@/app/settings/_ag/SaParts";
import { Button as BButton } from "@/components/base/buttons/button";
import { Select, SelectItem } from "@/components/base/select/select";
import { SearchField } from "@/components/base/search-field/search-field";
import { Chip } from "@/components/base/badges/chip";
import { SkeletonText } from "@/components/base/skeleton/skeleton";
import { fmtInt } from "@/components/dashboard/formatters";
import { RiTranslate2 } from "@remixicon/react";
import { useEffect, useMemo, useState } from "react";
import { deleteI18nOverride, getI18nOverrides, saveI18nOverride } from "@/services/api";
import type { Messages, Override } from "@/i18n/messages";
import { SUPPORTED_LOCALES, nativeLanguageName } from "@/i18n/config";
import { useAuth } from "@/contexts/AuthContext";
import { Textarea } from "@/app/settings/_ag/agUiCompat";
import { Checkbox } from "@/app/settings/_ag/agUiCompat";
import ErrorAlert from "@/components/ErrorAlert";
import ProtectedRoute from "@/components/ProtectedRoute";
import TranslationMemoryPanel from "@/components/i18n/TranslationMemoryPanel";
import common from "../../../../messages/en/common.json";
import errors from "../../../../messages/en/errors.json";
import payments from "../../../../messages/en/payments.json";
import privacy from "../../../../messages/en/privacy.json";

// Super Admin > Translations (ROW Wave 1, build spec item 3). The bundled English is the source; an override
// replaces one string for one locale. A key with no override shows English (or the machine translation).
// shortcut: namespaces listed by hand, add a line here when a messages/en/*.json file is added.
const ENGLISH: Record<string, Messages> = { common, errors, payments, privacy };

function flatten(m: Messages, prefix = ""): [string, string][] {
  return Object.entries(m).flatMap(([k, v]) =>
    typeof v === "string" ? [[prefix + k, v] as [string, string]] : flatten(v, `${prefix}${k}.`));
}

type Filter = "all" | "missing" | "unreviewed";

export default function TranslationsPage() {
  const { isSuperAdmin } = useAuth();
  const [locale, setLocale] = useState("fr");
  const [namespace, setNamespace] = useState("privacy");
  const [filter, setFilter] = useState<Filter>("all");
  const [search, setSearch] = useState("");
  const [overrides, setOverrides] = useState<Override[] | null>(null);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [busyKey, setBusyKey] = useState<string | null>(null);
  // Brief "Saved" next to the row that was just saved (the page gave no sign it worked).
  const [savedKey, setSavedKey] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!isSuperAdmin) return;
    setOverrides(null);
    setDrafts({});
    getI18nOverrides(locale).then(setOverrides).catch(() => setErrorMessage("Could not load translations."));
  }, [isSuperAdmin, locale]);

  const rows = useMemo(() => {
    const byKey = new Map((overrides ?? []).filter((o) => o.namespace === namespace).map((o) => [o.key, o]));
    const q = search.trim().toLowerCase();
    return flatten(ENGLISH[namespace])
      .map(([key, english]) => ({ key, english, override: byKey.get(key) }))
      .filter((r) => filter !== "missing" || !r.override)
      .filter((r) => filter !== "unreviewed" || (r.override && !r.override.reviewed))
      .filter((r) => !q || r.key.toLowerCase().includes(q) || r.english.toLowerCase().includes(q) || r.override?.text.toLowerCase().includes(q));
  }, [overrides, namespace, filter, search]);
  const overrideCount = (overrides ?? []).filter((o) => o.namespace === namespace).length;

  function replace(key: string, next: Override | null) {
    setOverrides((list) => [...(list ?? []).filter((o) => !(o.namespace === namespace && o.key === key)), ...(next ? [next] : [])]);
    setDrafts(({ [key]: _, ...rest }) => rest);
  }

  async function save(key: string, text: string, reviewed: boolean) {
    setBusyKey(key);
    try {
      replace(key, await saveI18nOverride(locale, namespace, key, text, reviewed));
      setSavedKey(key);
      setTimeout(() => setSavedKey((k) => (k === key ? null : k)), 2500);
    } catch (err: any) {
      setErrorMessage(err?.response?.data?.message || "Could not save the translation.");
    } finally {
      setBusyKey(null);
    }
  }

  async function reset(key: string) {
    setBusyKey(key);
    try {
      await deleteI18nOverride(locale, namespace, key);
      replace(key, null);
    } catch (err: any) {
      setErrorMessage(err?.response?.data?.message || "Could not remove the translation.");
    } finally {
      setBusyKey(null);
    }
  }

  if (!isSuperAdmin) {
    return (
      <ProtectedRoute>
        <div className="flex flex-col items-center justify-center py-20">
          <h3 className="m-0 text-headline-medium text-text-primary">Access Denied</h3>
          <p className="text-text-secondary mt-2">Only SuperAdmin can access settings.</p>
        </div>
      </ProtectedRoute>
    );
  }

  return (
    <ProtectedRoute>
      <div className="flex w-full flex-col gap-6">
        <SaHeader tabs={<HeroTabs tabs={SYSTEM_TABS} label="System" />} swapKey="translations" title="Translations" lead="Override any interface string for one language. Strings without an override show English." />

        {/* One card (owner 8 Dec): the filters, then the strings. */}
        <AgCard padded={false}>
          <div className="p-6">
          <AgSectionHead title="Find strings" hint={overrides == null ? "Loading" : `${fmtInt(rows.length)} strings shown, ${fmtInt(overrideCount)} overrides in ${nativeLanguageName(locale)}`} />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-12">
            <div className="lg:col-span-3">
              <Select label="Language" selectedKey={locale} onSelectionChange={(k) => { if (k != null) setLocale(String(k)); }}>
                {SUPPORTED_LOCALES.map((c) => <SelectItem key={c} id={c} textValue={`${nativeLanguageName(c)} (${c})`}>{nativeLanguageName(c)} ({c})</SelectItem>)}
              </Select>
            </div>
            <div className="lg:col-span-2">
              <Select label="Area" selectedKey={namespace} onSelectionChange={(k) => { if (k != null) setNamespace(String(k)); }}>
                {Object.keys(ENGLISH).map((ns) => <SelectItem key={ns} id={ns}>{ns}</SelectItem>)}
              </Select>
            </div>
            <div className="lg:col-span-3">
              <Select label="Show" selectedKey={filter} onSelectionChange={(k) => { if (k != null) setFilter(String(k) as Filter); }}>
                <SelectItem id="all">All strings</SelectItem>
                <SelectItem id="missing">No override yet</SelectItem>
                <SelectItem id="unreviewed">Not reviewed</SelectItem>
              </Select>
            </div>
            <div className="sm:col-span-2 lg:col-span-4">
              <SearchField label="Search" placeholder="Key or text" value={search} onChange={setSearch} />
            </div>
          </div>
          </div>
          <div className="hidden grid-cols-[minmax(0,1fr)_minmax(0,1fr)_220px] gap-4 border-y border-separator-border bg-background-secondary-default px-5 py-2.5 text-body-medium text-text-tertiary lg:grid">
            <span>Key and English</span><span>{nativeLanguageName(locale)}</span><span className="text-end">Actions</span>
          </div>
          {overrides == null ? (
            <div className="p-5" aria-busy="true"><SkeletonText lines={10} /></div>
          ) : rows.length === 0 ? (
            <SaEmpty icon={RiTranslate2} title="No strings match" text="Change the area, the Show filter or the search to see more strings." />
          ) : (
            <div className="divide-y divide-separator-border">
              {rows.map(({ key, english, override }) => {
                const draft = drafts[key] ?? override?.text ?? "";
                const changed = draft.trim() !== (override?.text ?? "");
                return (
                  <div key={key} className="grid gap-3 px-5 py-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_220px] lg:gap-4">
                    <div className="min-w-0">
                      <p className="m-0 break-all font-mono text-caption-regular text-text-tertiary">{key}</p>
                      <p className="m-0 mt-1 text-body-regular text-text-primary">{english}</p>
                      <div className="mt-1.5">
                        {!override ? <Chip variant="caption" color="gray">Uses English</Chip>
                          : override.reviewed ? <Chip variant="caption" color="lime">Reviewed</Chip>
                            : <Chip variant="caption" color="orange">Not reviewed</Chip>}
                      </div>
                    </div>
                    <Textarea
                      aria-label={`${key} in ${locale}`}
                      value={draft}
                      placeholder="Uses English"
                      onChange={(e) => setDrafts((d) => ({ ...d, [key]: e.target.value }))}
                    />
                    <div className="flex flex-wrap content-start items-center justify-end gap-2">
                      {override && (
                        <label className="me-auto flex items-center gap-2 text-body-regular text-text-secondary lg:me-0">
                          <Checkbox checked={override.reviewed} disabled={busyKey === key}
                            onCheckedChange={(v) => save(key, override.text, v === true)} />
                          Reviewed
                        </label>
                      )}
                      {override && <BButton size="small" variant="secondary" disabled={busyKey === key} onClick={() => reset(key)}>Use English</BButton>}
                      <BButton size="small" disabled={busyKey === key || !changed || !draft.trim()} onClick={() => save(key, draft.trim(), false)}>Save</BButton>
                      <span role="status" className="w-full text-end text-caption-regular text-status-lime-text">{savedKey === key ? "Saved" : ""}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </AgCard>

        <TranslationMemoryPanel locale={locale} />

        <ErrorAlert open={!!errorMessage} title="Error" description={errorMessage || ""} onOk={() => setErrorMessage(null)} />
      </div>
    </ProtectedRoute>
  );
}
