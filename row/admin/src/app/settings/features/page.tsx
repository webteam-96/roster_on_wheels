"use client";


import { AgCard } from "@/components/ag/AgUi";
import { useEffect, useState } from "react";
import { getFeatures, setFeature, type PlatformFeature } from "@/services/api";
import { useAuth } from "@/contexts/AuthContext";
import { Checkbox } from "@/app/settings/_ag/agUiCompat";
import { CardContent } from "@/app/settings/_ag/agUiCompat";
import ErrorAlert from "@/components/ErrorAlert";
import ProtectedRoute from "@/components/ProtectedRoute";

// Super Admin > Features: platform-wide module switches (api/Services/FeatureGate.cs). Flagged modules are built
// but off until switched on here. Skipped modules (not part of ROW) stay closed in the API and are not listed.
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
    } catch (err: any) {
      setErrorMessage(err?.response?.data?.message || "Could not change the feature.");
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

  return (
    <ProtectedRoute>
      <div className="flex w-full flex-col gap-6">
        <div className="flex items-center gap-3">
          <div>
            <h1 className="m-0 text-title-1-medium text-text-primary">Features</h1>
            <p className="m-0 mt-1 text-body-regular text-text-secondary">Turn a module on for everyone. Club and district module settings still apply.</p>
          </div>
        </div>

        {features == null ? (
          <div className="space-y-2" aria-busy="true">
            {[0, 1, 2, 3].map((i) => <div key={i} className="h-14 w-full animate-pulse rounded-md bg-muted" />)}
          </div>
        ) : (
          <>
            <section className="space-y-2">
              <h3 className="m-0 text-headline-medium text-text-primary">Off until switched on</h3>
              <AgCard padded={false}>
                <CardContent className="divide-y p-0">
                  {flagged.map((f) => (
                    <label key={f.key} className="flex items-center gap-3 p-4 text-sm">
                      <Checkbox checked={f.enabled} disabled={busyKey === f.key} onCheckedChange={(v) => toggle(f, v === true)} />
                      <span className="font-medium">{f.label}</span>
                      <span className="ml-auto text-text-secondary">{f.enabled ? "On" : "Off"}</span>
                    </label>
                  ))}
                </CardContent>
              </AgCard>
            </section>
          </>
        )}

        <ErrorAlert open={!!errorMessage} title="Error" description={errorMessage || ""} onOk={() => setErrorMessage(null)} />
      </div>
    </ProtectedRoute>
  );
}
