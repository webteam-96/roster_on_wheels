"use client";

import { Suspense, useState, useEffect } from "react";
import { useSearchParams } from "next/navigation";
import { useRouter } from "@/lib/curtainRouter";
import { createDistrict, uploadDistrictLogo, getZones, getZone } from "@/services/api";
import { useAuth } from "@/contexts/AuthContext";
import SuccessAlert from "@/components/SuccessAlert";
import ErrorAlert from "@/components/ErrorAlert";
import ProtectedRoute from "@/components/ProtectedRoute";
import DistrictForm from "@/app/districts/DistrictForm";
import { ZoneListItem } from "@/types/zone";
import { DEFAULT_COUNTRY } from "@/constants/countries";

import { defaultCurrency as instanceCurrency } from "@/lib/appFormat";
import { ListPageSkeleton } from "@/components/row/AppKit";
function NewDistrictForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const paramZoneId = searchParams.get("zoneId");
  const backUrl = paramZoneId ? `/zones/${paramZoneId}/districts` : "/districts";
  const { isSuperAdmin } = useAuth();
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [districtNumber, setDistrictNumber] = useState("");
  const [logoPath, setLogoPath] = useState<string | null>(null);
  const [isActive, setIsActive] = useState(true);
  const [zoneId, setZoneId] = useState<string>(paramZoneId || "");
  const [zoneName, setZoneName] = useState("");
  const [zones, setZones] = useState<ZoneListItem[]>([]);
  const [country, setCountry] = useState<string>(DEFAULT_COUNTRY);
  const [defaultCurrency, setDefaultCurrency] = useState<string>(instanceCurrency());
  const [timezone, setTimezone] = useState<string>("");
  const [showSuccess, setShowSuccess] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (paramZoneId) {
      (async () => {
        try {
          const z = await getZone(parseInt(paramZoneId));
          setZoneName(z.zoneName);
        } catch { /* ignore */ }
      })();
    } else {
      (async () => {
        try {
          const result = await getZones(1, 1000, undefined, 1);
          setZones(result.items);
        } catch { /* ignore */ }
      })();
    }
  }, [paramZoneId]);

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const result = await uploadDistrictLogo(file);
      setLogoPath(result.path);
    } catch (err: any) {
      setErrorMessage(err?.response?.data?.message || err?.response?.data || "Failed to upload logo.");
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const missing: string[] = [];
    if (!zoneId) missing.push("Zone");
    if (!districtNumber.trim()) missing.push("District Number");
    if (!country) missing.push("Country");
    if (missing.length > 0) {
      setErrorMessage(`Please fill in: ${missing.join(", ")}.`);
      return;
    }
    setLoading(true);
    try {
      await createDistrict({
        districtNumber: districtNumber.trim(),
        districtLogoPath: logoPath,
        isActive,
        fkZoneId: zoneId ? parseInt(zoneId) : null,
        country: country || DEFAULT_COUNTRY,
        defaultCurrency,
        timezone: timezone || null,
      });
      setShowSuccess(true);
    } catch (err) {
      const message = err && typeof err === "object" && "response" in err
        ? (err as { response?: { data?: { message?: string } } }).response?.data?.message || "Failed to create district."
        : "Failed to create district.";
      setErrorMessage(message);
    } finally {
      setLoading(false);
    }
  };

  if (!isSuperAdmin) {
    return (
      <div className="flex flex-col items-center justify-center py-20">
        <h3 className="text-lg font-semibold">Access Denied</h3>
        <p className="text-muted-foreground mt-2">Only SuperAdmin can create districts.</p>
      </div>
    );
  }

  return (
    <>
      <DistrictForm
        title="New district" lead="Create a new Rotary district" backUrl={backUrl} submitLabel="Create district" countryHint={country ? "" : "Country is required"}
        onSubmit={handleSubmit} onCancel={() => router.push(backUrl)} loading={loading} uploading={uploading}
        logoPath={logoPath} onLogoUpload={handleLogoUpload} zoneLocked={!!paramZoneId} zoneName={zoneName} zones={zones}
        zoneId={zoneId} setZoneId={setZoneId} country={country} setCountry={setCountry}
        defaultCurrency={defaultCurrency} setDefaultCurrency={setDefaultCurrency} timezone={timezone} setTimezone={setTimezone}
        districtNumber={districtNumber} setDistrictNumber={setDistrictNumber} isActive={isActive} setIsActive={setIsActive}
      />
      <SuccessAlert open={showSuccess} title="District Created" description="District created successfully." onOk={() => router.push(backUrl)} />
      <ErrorAlert open={!!errorMessage} title="Error" description={errorMessage || ""} onOk={() => setErrorMessage(null)} />
    </>
  );
}

export default function NewDistrictPage() {
  return (
    <ProtectedRoute>
      <Suspense fallback={<div className="flex items-center justify-center py-20"><ListPageSkeleton /></div>}>
        <NewDistrictForm />
      </Suspense>
    </ProtectedRoute>
  );
}
