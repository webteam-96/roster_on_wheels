"use client";

import { useState, useEffect } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { useRouter } from "@/lib/curtainRouter";
import { getDistrict, updateDistrict, uploadDistrictLogo, getZones, getZone } from "@/services/api";
import { useAuth } from "@/contexts/AuthContext";
import SuccessAlert from "@/components/SuccessAlert";
import ErrorAlert from "@/components/ErrorAlert";
import ProtectedRoute from "@/components/ProtectedRoute";
import DistrictForm from "@/app/districts/DistrictForm";
import { ZoneListItem } from "@/types/zone";
import { DEFAULT_COUNTRY } from "@/constants/countries";

import { defaultCurrency as instanceCurrency } from "@/lib/appFormat";
import { ListPageSkeleton } from "@/components/row/AppKit";
export default function EditDistrictPage() {
  const router = useRouter();
  const params = useParams();
  const searchParams = useSearchParams();
  const id = Number(params.id);
  const paramZoneId = searchParams.get("zoneId");
  const backUrl = paramZoneId ? `/zones/${paramZoneId}/districts` : "/districts";
  const { isSuperAdmin } = useAuth();
  const [loading, setLoading] = useState(false);
  const [fetching, setFetching] = useState(true);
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
    async function fetchData() {
      try {
        const district = await getDistrict(id);
        setDistrictNumber(district.districtNumber);
        setLogoPath(district.districtLogoPath);
        setIsActive(district.isActive);
        setZoneId(district.fkZoneId ? String(district.fkZoneId) : "");
        setCountry(district.country || DEFAULT_COUNTRY);
        setDefaultCurrency(district.defaultCurrency || instanceCurrency());
        setTimezone(district.timezone || "");

        if (paramZoneId) {
          const z = await getZone(parseInt(paramZoneId));
          setZoneName(z.zoneName);
        } else {
          const zonesResult = await getZones(1, 1000, undefined, 1);
          setZones(zonesResult.items);
        }
      } catch (err: any) {
        setErrorMessage(err?.response?.data?.message || err?.response?.data || "Failed to load district.");
      } finally {
        setFetching(false);
      }
    }
    fetchData();
  }, [id, paramZoneId]);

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
      await updateDistrict(id, {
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
        ? (err as { response?: { data?: { message?: string } } }).response?.data?.message || "Failed to update district."
        : "Failed to update district.";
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
          <p className="text-muted-foreground mt-2">Only SuperAdmin can edit districts.</p>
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
      <DistrictForm
        title="Edit district" lead="Update district details" backUrl={backUrl} submitLabel="Update district" countryHint="Country for this district"
        onSubmit={handleSubmit} onCancel={() => router.push(backUrl)} loading={loading} uploading={uploading}
        logoPath={logoPath} onLogoUpload={handleLogoUpload} zoneLocked={!!paramZoneId} zoneName={zoneName} zones={zones}
        zoneId={zoneId} setZoneId={setZoneId} country={country} setCountry={setCountry}
        defaultCurrency={defaultCurrency} setDefaultCurrency={setDefaultCurrency} timezone={timezone} setTimezone={setTimezone}
        districtNumber={districtNumber} setDistrictNumber={setDistrictNumber} isActive={isActive} setIsActive={setIsActive}
      />
      <SuccessAlert open={showSuccess} title="District Updated" description="District updated successfully." onOk={() => router.push(backUrl)} />
      <ErrorAlert open={!!errorMessage} title="Error" description={errorMessage || ""} onOk={() => setErrorMessage(null)} />
    </ProtectedRoute>
  );
}
