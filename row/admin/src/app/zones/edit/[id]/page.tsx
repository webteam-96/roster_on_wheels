"use client";

import { SaBack } from "@/app/settings/_ag/SaParts";
import { useState, useEffect } from "react";
import { useParams } from "next/navigation";
import { useRouter } from "@/lib/curtainRouter";
import { getZone, updateZone } from "@/services/api";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import SuccessAlert from "@/components/SuccessAlert";
import ErrorAlert from "@/components/ErrorAlert";
import ProtectedRoute from "@/components/ProtectedRoute";
import { AgCard, AgPage, AgSectionHead } from "@/components/ag/AgUi";
import { Button as BUIButton } from "@/components/base/buttons/button";
import { Input } from "@/components/base/input/input";
import { Checkbox } from "@/components/base/checkbox/checkbox";
import { AgHero } from "@/app/ag-dashboard/membership/agPageParts";
import { ListPageSkeleton } from "@/components/row/AppKit";

export default function EditZonePage() {
  const router = useRouter();
  const params = useParams();
  const id = Number(params.id);
  const { isSuperAdmin } = useAuth();
  const [loading, setLoading] = useState(false);
  const [fetching, setFetching] = useState(true);
  const [zoneName, setZoneName] = useState("");
  const [isActive, setIsActive] = useState(true);
  const [showSuccess, setShowSuccess] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    async function fetchZone() {
      try {
        const zone = await getZone(id);
        setZoneName(zone.zoneName);
        setIsActive(zone.isActive);
      } catch (err: any) {
        setErrorMessage(err?.response?.data?.message || err?.response?.data || "Failed to load zone.");
      } finally {
        setFetching(false);
      }
    }
    fetchZone();
  }, [id]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!zoneName.trim()) {
      setErrorMessage("Zone name is required.");
      return;
    }
    if (zoneName.trim().length > 100) {
      setErrorMessage("Zone name must be 100 characters or less.");
      return;
    }
    setLoading(true);
    try {
      await updateZone(id, { zoneName: zoneName.trim(), isActive });
      setShowSuccess(true);
    } catch (err) {
      const message = err && typeof err === "object" && "response" in err
        ? (err as { response?: { data?: { message?: string } } }).response?.data?.message || "Failed to update zone."
        : "Failed to update zone.";
      setErrorMessage(message);
    } finally {
      setLoading(false);
    }
  };

  if (!isSuperAdmin) {
    return (
      <ProtectedRoute>
        <div className="flex flex-col items-center justify-center py-20">
          <h3 className="text-lg font-semibold">Access Denied</h3>
          <p className="text-muted-foreground mt-2">Only SuperAdmin can edit zones.</p>
        </div>
      </ProtectedRoute>
    );
  }

  if (fetching) {
    return (
      <ProtectedRoute>
        <div className="flex items-center justify-center py-20">
          <ListPageSkeleton />
        </div>
      </ProtectedRoute>
    );
  }

  return (
    <ProtectedRoute>
      <form onSubmit={handleSubmit}>
        <AgPage>
          <SaBack href="/admin" label="Zones" />
          <AgHero title="Edit zone" lead="Update zone details" />
          <AgCard className="max-w-[720px]">
            <AgSectionHead title="Zone details" hint="Fields marked * are required." />
            <div className="grid gap-4 sm:grid-cols-2">
              <Input label="Zone name" value={zoneName} onChange={setZoneName} placeholder="e.g., South Asia" maxLength={100} isRequired hint="Zone Name is required" />
              <div className="flex items-end pb-7">
                <Checkbox isSelected={isActive} onChange={setIsActive}>Active</Checkbox>
              </div>
            </div>
            <div className="mt-6 flex flex-wrap justify-end gap-2 border-t border-separator-border pt-4">
              <BUIButton variant="secondary" onClick={() => router.push("/admin")}>Cancel</BUIButton>
              <BUIButton type="submit" disabled={loading}>{loading ? "Saving" : "Update zone"}</BUIButton>
            </div>
          </AgCard>
        </AgPage>
      </form>
      <SuccessAlert open={showSuccess} title="Zone Updated" description="Zone updated successfully." onOk={() => router.push("/admin")} />
      <ErrorAlert open={!!errorMessage} title="Error" description={errorMessage || ""} onOk={() => setErrorMessage(null)} />
    </ProtectedRoute>
  );
}
