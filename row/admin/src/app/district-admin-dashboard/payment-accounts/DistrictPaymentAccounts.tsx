"use client";

// District admin view of the payment accounts (owner 3 Dec: AG design on every admin page). A UI fork of
// components/payments/PaymentAccountsPanel (also used by club admin and super admin): same API calls, credential
// fields, gateway filter, dialog and messages; only the page frame and account cards differ. Keep the logic in step.
/**
 * Connect payments (master plan WS6-07, WS6-12). A district or club connects its
 * own Stripe or PayPal account: members pay into it directly and the platform
 * takes no split. Only gateways that can receive money in the owner's country
 * are offered. Keys are write-only: after saving, only their last four
 * characters come back.
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { Check, Copy, Loader2, Plus, PowerOff, Power, RefreshCw } from "@/components/icons";
import { AgCard, AgPill, AgSectionHead, AgError } from "@/components/ag/AgUi";
import CollectionModeCard from "@/components/payments/CollectionModeCard";
import { AgHero, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { Skeleton } from "@/components/base/skeleton/skeleton";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useBrand } from "@/contexts/BrandContext";
import { useFormat } from "@/hooks/useFormat";
import { getErrorMessage } from "@/lib/errors";
import {
  connectPaymentAccount,
  getGatewayCoverage,
  getPaymentAccounts,
  reverifyPaymentAccount,
  setPaymentAccountActive,
} from "@/services/api";
import type { AccountOwnerType, GatewayCode, GatewayCoverage, PaymentAccount } from "@/types/payments";

/** Credential fields per gateway; names are the keys of ConnectAccountRequest.credentials. */
const CREDENTIAL_FIELDS: Record<"stripe" | "paypal" | "simulated", { name: string; secret: boolean }[]> = {
  simulated: [],
  stripe: [
    { name: "secretKey", secret: true },
    { name: "webhookSecret", secret: true },
  ],
  paypal: [
    { name: "clientId", secret: false },
    { name: "clientSecret", secret: true },
    { name: "webhookId", secret: false },
  ],
};

const CONNECTABLE: GatewayCode[] = ["stripe", "paypal", "simulated"];

function CopyButton({ value }: { value: string }) {
  const t = useTranslations("payments.accounts");
  const [copied, setCopied] = useState(false);
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      className="shrink-0 gap-1.5"
      onClick={() =>
        navigator.clipboard?.writeText(value).then(() => {
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        })
      }
    >
      {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
      {copied ? t("copied") : t("copy")}
    </Button>
  );
}

function AccountCard({ account, onChange }: { account: PaymentAccount; onChange: (a: PaymentAccount) => void }) {
  const t = useTranslations("payments");
  const tRoot = useTranslations();
  const fmt = useFormat();
  const [busy, setBusy] = useState<"verify" | "active" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const gatewayName = t(`gateways.${account.gateway}`);

  const run = async (kind: "verify" | "active", call: () => Promise<PaymentAccount>) => {
    setBusy(kind);
    setError(null);
    try {
      onChange(await call());
    } catch (e) {
      setError(getErrorMessage(e, tRoot));
    } finally {
      setBusy(null);
    }
  };

  const status = !account.isActive ? "inactive" : account.verifiedAt ? "verified" : "unverified";

  return (
    <AgCard ariaLabel={account.displayName}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="m-0 text-headline-medium text-text-primary">{account.displayName}</h3>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <AgPill tone={status === "verified" ? "good" : status === "unverified" ? "warn" : "neutral"}>{t(`accounts.status.${status}`)}</AgPill>
            <AgPill tone="info">{gatewayName}</AgPill>
            <AgPill>{account.currency}</AgPill>
          </div>
          <p className="m-0 mt-2 text-body-regular text-text-secondary">
            {account.secretLast4 && <span>{t("accounts.secret", { last4: account.secretLast4 })}</span>}
            {account.secretLast4 && account.verifiedAt && <span aria-hidden> · </span>}
            {account.verifiedAt && <span>{t("accounts.verifiedOn", { date: fmt.dateTime(account.verifiedAt) })}</span>}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            size="sm"
            className="gap-1.5"
            disabled={busy !== null || !account.isActive}
            onClick={() => run("verify", () => reverifyPaymentAccount(account.id))}
          >
            {busy === "verify" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
            {t("accounts.reverify")}
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="gap-1.5"
            disabled={busy !== null}
            onClick={() => run("active", () => setPaymentAccountActive(account.id, !account.isActive))}
          >
            {busy === "active" ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : account.isActive ? (
              <PowerOff className="h-3.5 w-3.5" />
            ) : (
              <Power className="h-3.5 w-3.5" />
            )}
            {account.isActive ? t("accounts.deactivate") : t("accounts.activate")}
          </Button>
        </div>
      </div>

      {account.webhookUrl && <div className="mt-5 rounded-2lg bg-background-secondary-default p-4">
        <Label className="text-body-medium text-text-secondary">{t("accounts.webhook")}</Label>
        <div className="mt-2 flex items-center gap-2">
          <code className="min-w-0 flex-1 truncate rounded-lg border border-separator-border bg-background-primary-default px-3 py-2 text-caption-1-medium text-text-primary" title={account.webhookUrl}>
            {account.webhookUrl}
          </code>
          <CopyButton value={account.webhookUrl} />
        </div>
        <p className="m-0 mt-2 text-caption-1-medium text-text-secondary">{t("accounts.webhookHelp", { gateway: gatewayName })}</p>
      </div>}

      {error && <p className="m-0 mt-3 text-body-regular text-status-rose-text" role="alert">{error}</p>}
    </AgCard>
  );
}

function ConnectDialog({
  open,
  onOpenChange,
  gateways,
  ownerType,
  ownerId,
  onConnected,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  gateways: GatewayCode[];
  ownerType: AccountOwnerType;
  ownerId: number;
  onConnected: (a: PaymentAccount) => void;
}) {
  const t = useTranslations("payments");
  const tRoot = useTranslations();
  const brand = useBrand();
  const [gateway, setGateway] = useState<GatewayCode>(gateways[0] ?? "stripe");
  const [displayName, setDisplayName] = useState("");
  const [currency, setCurrency] = useState(brand.locale.defaultCurrency);
  const [credentials, setCredentials] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setGateway(gateways[0] ?? "stripe");
      setDisplayName("");
      setCurrency(brand.locale.defaultCurrency);
      setCredentials({});
      setError(null);
    }
  }, [open, gateways, brand.locale.defaultCurrency]);

  const fields = CREDENTIAL_FIELDS[gateway as "stripe" | "paypal" | "simulated"] ?? [];

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!displayName.trim() || fields.some((f) => !credentials[f.name]?.trim())) {
      setError(t("connect.required"));
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const account = await connectPaymentAccount({
        ownerType,
        ownerId,
        gateway,
        displayName: displayName.trim(),
        currency,
        credentials: Object.fromEntries(fields.map((f) => [f.name, credentials[f.name].trim()])),
      });
      onConnected(account);
      onOpenChange(false);
    } catch (err) {
      setError(getErrorMessage(err, tRoot));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <form onSubmit={submit} className="space-y-4">
          <DialogHeader>
            <DialogTitle>{t("connect.title")}</DialogTitle>
            <DialogDescription>{t("connect.description")}</DialogDescription>
          </DialogHeader>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="pa-gateway">{t("connect.gateway")}</Label>
              <Select value={gateway} onValueChange={(v) => { setGateway(v as GatewayCode); setCredentials({}); }}>
                <SelectTrigger id="pa-gateway"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {gateways.map((g) => (
                    <SelectItem key={g} value={g}>{t(`gateways.${g}`)}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pa-currency">{t("connect.currency")}</Label>
              <Select value={currency} onValueChange={setCurrency}>
                <SelectTrigger id="pa-currency"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {brand.locale.currencies.map((c) => (
                    <SelectItem key={c} value={c}>{c}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="pa-name">{t("connect.displayName")}</Label>
            <Input
              id="pa-name"
              value={displayName}
              maxLength={100}
              placeholder={t("connect.displayNamePlaceholder")}
              onChange={(e) => setDisplayName(e.target.value)}
            />
          </div>

          {fields.map((f) => (
            <div key={`${gateway}-${f.name}`} className="space-y-1.5">
              <Label htmlFor={`pa-${f.name}`}>{t(`fields.${gateway}.${f.name}`)}</Label>
              <Input
                id={`pa-${f.name}`}
                type={f.secret ? "password" : "text"}
                autoComplete="off"
                spellCheck={false}
                className="font-mono text-sm"
                value={credentials[f.name] ?? ""}
                onChange={(e) => setCredentials((c) => ({ ...c, [f.name]: e.target.value }))}
              />
              <p className="text-caption-1-medium text-text-secondary">{t(`fields.${gateway}.${f.name}Hint`)}</p>
            </div>
          ))}

          {error && <p className="text-body-regular text-status-rose-text" role="alert">{error}</p>}

          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={submitting}>
              {t("connect.cancel")}
            </Button>
            <Button type="submit" disabled={submitting} className="gap-1.5">
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              {submitting ? t("connect.submitting") : t("connect.submit")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export default function DistrictPaymentAccounts({ ownerType, ownerId }: { ownerType: AccountOwnerType; ownerId: number | null }) {
  const t = useTranslations("payments");
  const tRoot = useTranslations();
  const [accounts, setAccounts] = useState<PaymentAccount[] | null>(null);
  const [coverage, setCoverage] = useState<GatewayCoverage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);

  const load = useCallback(async () => {
    if (!ownerId) return;
    setAccounts(null);
    setError(null);
    try {
      const [list, cov] = await Promise.all([getPaymentAccounts(ownerType, ownerId), getGatewayCoverage(ownerType, ownerId)]);
      setAccounts(list);
      setCoverage(cov);
    } catch (e) {
      setAccounts([]);
      setError(getErrorMessage(e, tRoot));
    }
  }, [ownerType, ownerId, tRoot]);

  useEffect(() => {
    load();
  }, [load]);

  // The API lists only the gateway switched on for this instance (Payments:Provider).
  const gateways = useMemo(() => CONNECTABLE.filter((g) => coverage?.gateways.includes(g)), [coverage]);
  const gatewayList = gateways.map((g) => t(`gateways.${g}`)).join(", ");

  const replace = (updated: PaymentAccount) => {
    setAccounts((list) => (list ?? []).map((a) => (a.id === updated.id ? updated : a)));
    setNotice(t("accounts.updated"));
  };

  if (!ownerId) {
    return <p className="p-6 text-body-regular text-text-tertiary">{t("accounts.selectOwner")}</p>;
  }

  const list = accounts ?? [];
  const verified = list.filter((a) => a.isActive && a.verifiedAt).length;
  const active = list.filter((a) => a.isActive).length;
  const coverageLine = coverage
    ? gateways.length === 0
      ? t("accounts.notAvailable")
      : coverage.countryName
        ? t("accounts.coverage", { country: coverage.countryName, gateways: gatewayList })
        : t("accounts.coverageUnknown", { gateways: gatewayList })
    : null;

  return (
    <div className="flex flex-col gap-5">
      <AgHero
        chips={<>
          <HeroChip dot={verified > 0 ? "#4ADE80" : "#F7A81B"}>{verified > 0 ? t("accounts.status.verified") : t("accounts.status.unverified")}</HeroChip>
          {coverage?.countryName && <HeroChip>{coverage.countryName}</HeroChip>}
        </>}
        title={t("accounts.title")}
        lead={t("accounts.intro")}
        action={
          <Button onClick={() => setDialogOpen(true)} disabled={accounts === null || gateways.length === 0} variant="secondary" className="gap-1.5">
            <Plus className="h-4 w-4" />
            {t("accounts.connect")}
          </Button>
        }
      >
        <HeroTile label="Accounts connected" value={accounts === null ? "\u2026" : list.length} sub={`${active} active`} />
        <HeroTile label="Verified" value={accounts === null ? "\u2026" : verified} sub="active and checked with the gateway" />
        <HeroTile label="Gateways available" value={coverage ? gateways.length : "\u2026"} sub={gateways.length ? gatewayList : "none switched on yet"} />
      </AgHero>

      <CollectionModeCard ownerType={ownerType} ownerId={ownerId} />

      {coverageLine && (
        <AgCard className="flex flex-wrap items-center gap-3" ariaLabel="Gateway coverage">
          <AgPill tone={gateways.length ? "info" : "warn"}>{gateways.length ? "Coverage" : "Offline only"}</AgPill>
          <p className="m-0 text-body-medium text-text-primary">{coverageLine}</p>
        </AgCard>
      )}

      {error && <AgError message={error} />}
      {notice && <AgCard className="flex flex-wrap items-center gap-3" ariaLabel="Saved"><AgPill tone="good">Saved</AgPill><p role="status" className="m-0 text-body-medium text-text-primary">{notice}</p></AgCard>}

      {accounts === null ? (
        <AgCard ariaLabel={t("accounts.loading")}>
          <div className="flex flex-col gap-3" aria-busy="true"><Skeleton className="h-6 w-48 rounded-lg" /><Skeleton className="h-5 w-2/3 rounded-lg" /><Skeleton className="h-10 w-full rounded-lg" /></div>
        </AgCard>
      ) : accounts.length === 0 ? (
        !error && (
          <AgCard>
            <AgSectionHead title="No account connected" hint={t("accounts.empty")} />
            <div className="grid gap-4 sm:grid-cols-3">
              {[
                ["1", "Connect", "Add your gateway keys. They are write-only: only the last four characters come back."],
                ["2", "Register the webhook", "Copy the webhook URL shown on the account into your gateway dashboard."],
                ["3", "Take payments", "Dues campaigns and event links then pay straight into this account."],
              ].map(([n, h, d]) => (
                <div key={n} className="rounded-2lg bg-background-secondary-default p-4">
                  <span className="text-caption-1-medium tabular-nums text-text-tertiary">Step {n}</span>
                  <p className="m-0 mt-1 text-body-medium text-text-primary">{h}</p>
                  <p className="m-0 mt-1 text-caption-1-medium text-text-secondary">{d}</p>
                </div>
              ))}
            </div>
            <div className="mt-5 flex justify-end">
              <Button onClick={() => setDialogOpen(true)} disabled={gateways.length === 0} className="gap-1.5">
                <Plus className="h-4 w-4" />
                {t("accounts.connect")}
              </Button>
            </div>
          </AgCard>
        )
      ) : (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          {accounts.map((a) => (
            <AccountCard key={a.id} account={a} onChange={replace} />
          ))}
        </div>
      )}

      <ConnectDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        gateways={gateways}
        ownerType={ownerType}
        ownerId={ownerId}
        onConnected={(a) => {
          setAccounts((list) => [a, ...(list ?? []).filter((x) => x.id !== a.id)]);
          setNotice(t("connect.success", { gateway: t(`gateways.${a.gateway}`) }));
        }}
      />
    </div>
  );
}
