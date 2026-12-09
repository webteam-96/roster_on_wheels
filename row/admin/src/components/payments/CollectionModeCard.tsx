"use client";

/**
 * Online / Offline switch on the district and club Payments pages. Offline: the API refuses every online payment
 * owed to this district or club (a district's switch also covers its clubs); admins record payments by hand.
 */

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { AgCard, AgPill } from "@/components/ag/AgUi";
import { Switch } from "@/components/base/switch/switch";
import { Skeleton } from "@/components/base/skeleton/skeleton";
import { getErrorMessage } from "@/lib/errors";
import { getPaymentCollection, setPaymentCollection } from "@/services/api";
import type { AccountOwnerType } from "@/types/payments";

export default function CollectionModeCard({ ownerType, ownerId }: { ownerType: AccountOwnerType; ownerId: number }) {
  const t = useTranslations("payments.collection");
  const tRoot = useTranslations();
  const [state, setState] = useState<{ collectOnline: boolean; districtOffline: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    getPaymentCollection(ownerType, ownerId)
      .then((s) => live && setState(s))
      .catch((e) => live && setError(getErrorMessage(e, tRoot)));
    return () => { live = false; };
  }, [ownerType, ownerId, tRoot]);

  const toggle = async (collectOnline: boolean) => {
    if (!state) return;
    setBusy(true);
    setError(null);
    try {
      await setPaymentCollection(ownerType, ownerId, collectOnline);
      setState({ ...state, collectOnline });
    } catch (e) {
      setError(getErrorMessage(e, tRoot));
    } finally {
      setBusy(false);
    }
  };

  const online = state?.collectOnline ?? false;
  return (
    <AgCard className="flex flex-wrap items-center gap-4" ariaLabel={t("title")}>
      <div className="min-w-0 flex-1">
        <p className="m-0 flex items-center gap-2 text-headline-semibold text-text-primary">
          {t("title")}
          {state && <AgPill tone={online ? "good" : "warn"}>{online ? t("online") : t("offline")}</AgPill>}
        </p>
        {state === null && !error ? (
          <Skeleton className="mt-2 h-4 w-72" />
        ) : (
          <p className="m-0 mt-1 text-body-regular text-text-secondary">
            {busy ? t("saving") : online ? t("onlineHelp") : t("offlineHelp")}
          </p>
        )}
        {state?.districtOffline && <p className="m-0 mt-1 text-body-regular text-text-secondary">{t("districtOffline")}</p>}
        {error && <p role="alert" className="m-0 mt-1 text-body-regular text-status-rose-text">{error}</p>}
      </div>
      <Switch
        aria-label={`${t("title")}: ${online ? t("online") : t("offline")}`}
        isSelected={online}
        isDisabled={state === null || busy}
        onChange={toggle}
        className="shrink-0"
      />
    </AgCard>
  );
}
