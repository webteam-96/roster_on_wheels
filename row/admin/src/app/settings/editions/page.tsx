"use client";


import { AgCard } from "@/components/ag/AgUi";
import HeroTabs from "@/components/ag/HeroTabs";
import { MODULES_FEATURES_TABS } from "@/components/superadmin/superAdminNav";
import { AgHero } from "@/app/ag-dashboard/membership/agPageParts";
import { useEffect, useMemo, useState } from "react";
import { getEditions, getModules, updateEdition, type Edition } from "@/services/api";
import type { Module } from "@/types/module";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/app/settings/_ag/agUiCompat";
import { Label } from "@/app/settings/_ag/agUiCompat";
import { Checkbox } from "@/app/settings/_ag/agUiCompat";
import { CardContent } from "@/app/settings/_ag/agUiCompat";
import SuccessAlert from "@/components/SuccessAlert";
import ErrorAlert from "@/components/ErrorAlert";
import { Loader2, Save } from "@/components/icons";
import ProtectedRoute from "@/components/ProtectedRoute";

// Super Admin > Editions (ROW Wave 1, build spec item 5): an edition is the set of modules a tenant gets.
export default function EditionsPage() {
  const { isSuperAdmin } = useAuth();
  const [editions, setEditions] = useState<Edition[]>([]);
  const [modules, setModules] = useState<Module[]>([]);
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [keys, setKeys] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!isSuperAdmin) return;
    Promise.all([getEditions(), getModules()])
      .then(([e, m]) => {
        setEditions(e);
        setModules(m);
        if (e[0]) pick(e[0]);
      })
      .catch(() => setErrorMessage("Could not load editions."))
      .finally(() => setLoading(false));
  }, [isSuperAdmin]);

  function pick(e: Edition) {
    setCode(e.code);
    setName(e.name);
    setKeys(new Set(e.moduleKeys));
  }

  const grouped = useMemo(() => {
    const g = new Map<string, Module[]>();
    for (const m of modules) g.set(m.categoryName, [...(g.get(m.categoryName) ?? []), m]);
    return [...g.entries()];
  }, [modules]);

  function toggle(key: string) {
    setKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  async function save() {
    setSaving(true);
    try {
      const saved = await updateEdition(code, name, [...keys]);
      setEditions((list) => list.map((e) => (e.code === code ? { ...e, name: saved.name, moduleKeys: saved.moduleKeys } : e)));
      setSuccessMessage("Edition saved. Apply it from Tenants to switch a district's modules.");
    } catch (err: any) {
      setErrorMessage(err?.response?.data?.message || "Could not save the edition.");
    } finally {
      setSaving(false);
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
        <AgHero tabs={<HeroTabs tabs={MODULES_FEATURES_TABS} label="Modules and features" />} swapKey="editions" title="Editions" lead="Choose which modules each edition switches on" />

        {loading ? (
          <div className="space-y-3" aria-busy="true">
            <div className="h-10 w-full max-w-xl animate-pulse rounded-md bg-muted" />
            <div className="h-64 w-full animate-pulse rounded-md bg-muted" />
          </div>
        ) : (
          <>
            <div className="flex flex-wrap gap-2" role="tablist" aria-label="Editions">
              {editions.map((e) => (
                <Button key={e.code} role="tab" aria-selected={e.code === code}
                  variant={e.code === code ? "default" : "outline"} onClick={() => pick(e)}>
                  {e.name} <span className="ml-2 text-xs opacity-75">{e.moduleKeys.length}</span>
                </Button>
              ))}
            </div>

            <AgCard padded={false}>
              <CardContent className="space-y-6 p-6">
                <div className="max-w-sm space-y-2">
                  <Label htmlFor="edition-name">Name</Label>
                  <Input id="edition-name" value={name} maxLength={100} onChange={(e) => setName(e.target.value)} />
                  <p className="text-xs text-text-secondary">Code: {code}</p>
                </div>

                {grouped.map(([category, list]) => (
                  <fieldset key={category} className="space-y-2">
                    <legend className="text-sm font-semibold">{category}</legend>
                    <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                      {list.map((m) => (
                        <label key={m.moduleKey} className="flex items-center gap-2 text-sm">
                          <Checkbox checked={keys.has(m.moduleKey)} onCheckedChange={() => toggle(m.moduleKey)} />
                          <span>{m.moduleName}</span>
                          <span className="text-xs text-text-secondary">{m.moduleLevel}</span>
                        </label>
                      ))}
                    </div>
                  </fieldset>
                ))}

                <Button onClick={save} disabled={saving || !code}>
                  {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
                  Save edition
                </Button>
              </CardContent>
            </AgCard>
          </>
        )}

        <SuccessAlert open={!!successMessage} title="Saved" description={successMessage || ""} onOk={() => setSuccessMessage(null)} />
        <ErrorAlert open={!!errorMessage} title="Error" description={errorMessage || ""} onOk={() => setErrorMessage(null)} />
      </div>
    </ProtectedRoute>
  );
}
