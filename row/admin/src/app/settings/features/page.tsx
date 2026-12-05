"use client";

import HeroTabs from "@/components/ag/HeroTabs";
import { MODULES_FEATURES_TABS } from "@/components/superadmin/superAdminNav";
import { useEffect, useState } from "react";
import { getFeatures, setFeature, type PlatformFeature } from "@/services/api";
import { useAuth } from "@/contexts/AuthContext";
import { Switch } from "@/components/base/switch/switch";
import { Skeleton } from "@/components/base/skeleton/skeleton";
import { AgHero, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import ErrorAlert from "@/components/ErrorAlert";
import ProtectedRoute from "@/components/ProtectedRoute";
import { cx } from "@/utils/cx";
import { splitLabel } from "@/lib/featureLabel";

// Super Admin > Features: platform-wide module switches (api/Services/FeatureGate.cs). Flagged modules are built
// but off until switched on here. Skipped modules (not part of ROW) stay closed in the API and are not listed.
// Owner 6 Dec: one card per feature with a switch; a switched-on card is tinted a light green, a switched-off one a
// light red (low opacity, not the dark shades).

export default function FeaturesPage() {
  const { isSuperAdmin } = useAuth();
  const [features, setFeatures] = useState<PlatformFeature[] | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!isSuperAdmin) return;
    getFeatures().then(setFeatures).catch(() => setErrorMessage("Could not load the features."));
  }, [isSuperAdmin]);

  async function toggle(f: PlatformFeature, enabled: boolean) {
    setBusyKey(f.key);
    try {
      await setFeature(f.key, enabled);
      setFeatures((list) => (list ?? []).map((x) => (x.key === f.key ? { ...x, enabled } : x)));
      window.dispatchEvent(new Event("row:features-changed"));
    } catch (err: unknown) {
      const message = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      setErrorMessage(message || "Could not change the feature.");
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

  const flagged = (features ?? []).filter((f) => f.kind === "flagged");
  const on = flagged.filter((f) => f.enabled).length;

  return (
    <ProtectedRoute>
      <div className="flex w-full flex-col gap-6">
        <AgHero
          tabs={<HeroTabs tabs={MODULES_FEATURES_TABS} label="Modules and features" />}
          swapKey="features"
          title="Features"
          lead="Turn a module on for everyone. Club and district module settings still apply."
        >
          <HeroTile label="Switched on" value={features ? on.toLocaleString() : "-"} sub="available to every club and district" />
          <HeroTile label="Switched off" value={features ? (flagged.length - on).toLocaleString() : "-"} sub="hidden everywhere" />
          <HeroTile label="Features" value={features ? flagged.length.toLocaleString() : "-"} sub="that can be switched" />
        </AgHero>

        {features == null ? (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3" aria-busy="true" aria-label="Loading features">
            {Array.from({ length: 9 }, (_, i) => <Skeleton key={i} className="h-[92px] rounded-2lg" />)}
          </div>
        ) : (
          <ul className="m-0 grid list-none gap-3 p-0 sm:grid-cols-2 xl:grid-cols-3">
            {flagged.map((f) => {
              const { name, detail } = splitLabel(f.label);
              const busy = busyKey === f.key;
              return (
                <li
                  key={f.key}
                  className={cx(
                    "flex items-start gap-4 rounded-2lg border p-4 transition-colors duration-200",
                    f.enabled ? "border-green-500/25 bg-green-500/[0.07]" : "border-red-500/25 bg-red-500/[0.07]",
                    busy && "opacity-60",
                  )}
                >
                  <div className="min-w-0 flex-1">
                    <p className="m-0 text-headline-semibold text-text-primary">{name}</p>
                    {detail && <p className="m-0 mt-1 text-body-regular text-text-secondary">{detail}</p>}
                    <p className={cx("m-0 mt-2 text-caption-1-medium", f.enabled ? "text-green-700 dark:text-green-400" : "text-red-700 dark:text-red-400")}>
                      {busy ? "Saving" : f.enabled ? "Active" : "Inactive"}
                    </p>
                  </div>
                  <Switch
                    aria-label={`${name}: ${f.enabled ? "on" : "off"}`}
                    isSelected={f.enabled}
                    isDisabled={busy}
                    onChange={(v) => toggle(f, v)}
                    className="mt-0.5 shrink-0"
                  />
                </li>
              );
            })}
          </ul>
        )}

        <ErrorAlert open={!!errorMessage} title="Error" description={errorMessage || ""} onOk={() => setErrorMessage(null)} />
      </div>
    </ProtectedRoute>
  );
}
