"use client";

/**
 * Club admin view of the club's own Stripe / PayPal accounts, in the AG design.
 * FORK of components/payments/PaymentAccountsPanel.tsx (still used by district admin): same API calls, validation,
 * messages and secret handling (keys are write-only; only secretLast4 is ever shown). Logic changes must be made in
 * BOTH files.
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import {
  RiAddLine, RiCheckLine, RiFileCopyLine, RiRefreshLine, RiShutDownLine, RiPlayCircleLine,
} from "@remixicon/react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { AgBento, AgCard, AgPage, AgPill, AgSectionHead, type AgTone } from "@/components/ag/AgUi";
import CollectionModeCard from "@/components/payments/CollectionModeCard";
import { AgHero, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { Button, ButtonLink } from "@/components/base/buttons/button";
import { Input } from "@/components/base/input/input";
import { Select, SelectItem } from "@/components/base/select/select";
import { Skeleton } from "@/components/base/skeleton/skeleton";
import { useBrand } from "@/contexts/BrandContext";
import { useFormat } from "@/hooks/useFormat";
import { getErrorMessage } from "@/lib/errors";
import {
  connectPaymentAccount, getGatewayCoverage, getPaymentAccounts, reverifyPaymentAccount, setPaymentAccountActive,
} from "@/services/api";
import type { AccountOwnerType, GatewayCode, GatewayCoverage, PaymentAccount } from "@/types/payments";

/** Credential fields per gateway; names are the keys of ConnectAccountRequest.credentials. (Same as the shared panel.) */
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
const OWNER: AccountOwnerType = "club";

function CopyButton({ value }: { value: string }) {
  const t = useTranslations("payments.accounts");
  const [copied, setCopied] = useState(false);
  return (
    <Button
      variant="secondary"
      size="small"
      className="shrink-0"
      leadingIcon={copied ? RiCheckLine : RiFileCopyLine}
      onClick={() =>
        navigator.clipboard?.writeText(value).then(() => {
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        })
      }
    >
      {copied ? t("copied") : t("copy")}
    </Button>
  );
}

const statusTone: Record<"verified" | "unverified" | "inactive", AgTone> = { verified: "good", unverified: "warn", inactive: "neutral" };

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
    <AgCard className="flex flex-col gap-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="m-0 truncate text-headline-semibold text-text-primary" title={account.displayName}>{account.displayName}</h3>
          <div className="mt-2 flex flex-wrap gap-2">
            <AgPill tone="info">{gatewayName}</AgPill>
            <AgPill>{account.currency}</AgPill>
          </div>
        </div>
        <AgPill tone={statusTone[status]}>{t(`accounts.status.${status}`)}</AgPill>
      </div>

      <dl className="m-0 grid gap-4 sm:grid-cols-2">
        <div className="min-w-0">
          <dt className="text-body-medium text-text-secondary">Key</dt>
          <dd className="m-0 mt-0.5 text-body-semibold text-text-primary">
            {account.secretLast4 ? t("accounts.secret", { last4: account.secretLast4 }) : "-"}
          </dd>
        </div>
        <div className="min-w-0">
          <dt className="text-body-medium text-text-secondary">{t("accounts.status.verified")}</dt>
          <dd className="m-0 mt-0.5 text-body-semibold text-text-primary">
            {account.verifiedAt ? fmt.dateTime(account.verifiedAt) : "-"}
          </dd>
        </div>
      </dl>

      {account.webhookUrl && (
        <div>
          <div className="text-body-medium text-text-secondary">{t("accounts.webhook")}</div>
          <div className="mt-1.5 flex items-center gap-2">
            <code
              className="min-w-0 flex-1 truncate rounded-lg border border-separator-border bg-background-secondary-default px-3 py-2 text-caption-1-medium text-text-primary"
              title={account.webhookUrl}
            >
              {account.webhookUrl}
            </code>
            <CopyButton value={account.webhookUrl} />
          </div>
          <p className="m-0 mt-1.5 text-caption-1-medium text-text-secondary">{t("accounts.webhookHelp", { gateway: gatewayName })}</p>
        </div>
      )}

      {error && <p className="m-0 text-body-medium text-text-error-primary" role="alert">{error}</p>}

      <div className="mt-auto flex flex-wrap justify-end gap-2 border-t border-separator-border pt-4">
        <Button
          variant="secondary"
          size="small"
          leadingIcon={account.isActive ? RiShutDownLine : RiPlayCircleLine}
          disabled={busy !== null}
          onClick={() => run("active", () => setPaymentAccountActive(account.id, !account.isActive))}
        >
          {account.isActive ? t("accounts.deactivate") : t("accounts.activate")}
        </Button>
        <Button
          variant="primary"
          size="small"
          leadingIcon={RiRefreshLine}
          disabled={busy !== null || !account.isActive}
          onClick={() => run("verify", () => reverifyPaymentAccount(account.id))}
        >
          {t("accounts.reverify")}
        </Button>
      </div>
    </AgCard>
  );
}

function ConnectDialog({
  open, onOpenChange, gateways, ownerId, onConnected,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  gateways: GatewayCode[];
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
        ownerType: OWNER,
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
      <DialogContent className="max-w-xl">
        <form onSubmit={submit} className="flex flex-col gap-5">
          <DialogHeader>
            <DialogTitle>{t("connect.title")}</DialogTitle>
            <DialogDescription>{t("connect.description")}</DialogDescription>
          </DialogHeader>

          <div className="grid gap-4 sm:grid-cols-2">
            <Select
              label={t("connect.gateway")}
              className="w-full"
              selectedKey={gateway}
              onSelectionChange={(k) => { if (k != null) { setGateway(String(k) as GatewayCode); setCredentials({}); } }}
            >
              {gateways.map((g) => <SelectItem key={g} id={g} textValue={t(`gateways.${g}`)}>{t(`gateways.${g}`)}</SelectItem>)}
            </Select>
            <Select
              label={t("connect.currency")}
              className="w-full"
              selectedKey={currency}
              onSelectionChange={(k) => { if (k != null) setCurrency(String(k)); }}
            >
              {brand.locale.currencies.map((c) => <SelectItem key={c} id={c} textValue={c}>{c}</SelectItem>)}
            </Select>
            <Input
              className="sm:col-span-2"
              label={t("connect.displayName")}
              value={displayName}
              maxLength={100}
              placeholder={t("connect.displayNamePlaceholder")}
              onChange={setDisplayName}
            />
            {fields.map((f) => (
              <Input
                key={`${gateway}-${f.name}`}
                className="sm:col-span-2"
                label={t(`fields.${gateway}.${f.name}`)}
                hint={t(`fields.${gateway}.${f.name}Hint`)}
                type={f.secret ? "password" : "text"}
                autoComplete="off"
                spellCheck="false"
                fieldClassName="font-mono"
                value={credentials[f.name] ?? ""}
                onChange={(v) => setCredentials((c) => ({ ...c, [f.name]: v }))}
              />
            ))}
          </div>

          {error && <p className="m-0 text-body-medium text-text-error-primary" role="alert">{error}</p>}

          <DialogFooter className="gap-2">
            <Button variant="secondary" onClick={() => onOpenChange(false)} disabled={submitting}>{t("connect.cancel")}</Button>
            <Button type="submit" disabled={submitting}>{submitting ? t("connect.submitting") : t("connect.submit")}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export default function ClubPaymentAccounts({ ownerId }: { ownerId: number | null }) {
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
      const [list, cov] = await Promise.all([getPaymentAccounts(OWNER, ownerId), getGatewayCoverage(OWNER, ownerId)]);
      setAccounts(list);
      setCoverage(cov);
    } catch (e) {
      setAccounts([]);
      setError(getErrorMessage(e, tRoot));
    }
  }, [ownerId, tRoot]);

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
    return <p className="m-0 p-6 text-body-regular text-text-secondary">{t("accounts.selectOwner")}</p>;
  }

  const live = (accounts ?? []).filter((a) => a.isActive && a.verifiedAt).length;
  const coverageText = !coverage
    ? null
    : gateways.length === 0
      ? t("accounts.notAvailable")
      : coverage.countryName
        ? t("accounts.coverage", { country: coverage.countryName, gateways: gatewayList })
        : t("accounts.coverageUnknown", { gateways: gatewayList });
  const connect = (
    <Button leadingIcon={RiAddLine} onClick={() => setDialogOpen(true)} disabled={accounts === null || gateways.length === 0}>
      {t("accounts.connect")}
    </Button>
  );

  return (
    <AgPage>
      <AgHero
        chips={<>
          <HeroChip>Payments</HeroChip>
          {coverage?.countryName && <HeroChip>{coverage.countryName}</HeroChip>}
          {coverage && <HeroChip dot={gateways.length ? "#4ADE80" : "#F7A81B"}>{gateways.length ? "Online payments on" : "Online payments off"}</HeroChip>}
        </>}
        title={t("accounts.title")}
        lead={t("accounts.intro")}
        action={connect}
      >
        <HeroTile label="Accounts connected" value={accounts === null ? "-" : accounts.length} sub="Stripe or PayPal" />
        <HeroTile label="Live and verified" value={accounts === null ? "-" : live} sub="Can take payments now" />
        <HeroTile label="Gateways available" value={coverage ? gateways.length : "-"} sub={gatewayList || "None switched on"} />
      </AgHero>

      {ownerId && <CollectionModeCard ownerType="club" ownerId={ownerId} />}

      {error && <AgCard className="flex items-center gap-3"><AgPill tone="bad">Error</AgPill><p role="alert" className="m-0 text-body-medium">{error}</p></AgCard>}
      {notice && <p className="m-0 text-body-medium text-text-primary" role="status"><AgPill tone="good">Done</AgPill> <span className="ms-2">{notice}</span></p>}

      <AgBento>
        <div className="flex min-w-0 flex-col gap-4 lg:col-span-8">
          {accounts === null ? (
            <div className="grid gap-4 md:grid-cols-2" aria-busy="true" aria-label={t("accounts.loading")}>
              <Skeleton className="h-[260px] rounded-2lg" />
              <Skeleton className="h-[260px] rounded-2lg" />
            </div>
          ) : accounts.length === 0 ? (
            !error && (
              <AgCard className="flex flex-col gap-5">
                <AgSectionHead title="Connect the club's account" hint={t("accounts.empty")} />
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="rounded-2lg bg-background-secondary-default p-4">
                    <div className="text-body-semibold text-text-primary">What this page will show</div>
                    <p className="m-0 mt-1 text-body-regular text-text-secondary">
                      Each connected account with its gateway, currency, the last four characters of its key, its
                      verification and the webhook address to paste at the gateway.
                    </p>
                  </div>
                  <div className="rounded-2lg bg-background-secondary-default p-4">
                    <div className="text-body-semibold text-text-primary">{gateways.length ? "Ready to connect" : "Why it is empty"}</div>
                    <p className="m-0 mt-1 text-body-regular text-text-secondary">{coverageText ?? t("accounts.loading")}</p>
                  </div>
                </div>
                <div className="flex flex-wrap justify-end gap-2 border-t border-separator-border pt-4">
                  <ButtonLink variant="secondary" href="/club-admin-dashboard/club-dues">Club dues</ButtonLink>
                  {connect}
                </div>
              </AgCard>
            )
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {accounts.map((a) => <AccountCard key={a.id} account={a} onChange={replace} />)}
            </div>
          )}
        </div>

        <AgCard className="lg:col-span-4">
          <AgSectionHead title="How it works" />
          <ol className="m-0 flex list-none flex-col gap-4 p-0">
            {[
              ["Connect", "Pick the gateway and paste the keys from its dashboard. Keys are write-only: after saving, only their last four characters come back."],
              ["Verify", "The key is checked with the gateway. Re-verify after you change a key at the gateway."],
              ["Paste the webhook", "Copy the webhook address shown on the account into the gateway so payments are confirmed here."],
            ].map(([head, body], i) => (
              <li key={head} className="flex gap-3">
                <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-background-tertiary-default text-body-semibold tabular-nums text-text-primary">{i + 1}</span>
                <div className="min-w-0">
                  <div className="text-body-semibold text-text-primary">{head}</div>
                  <p className="m-0 mt-0.5 text-body-regular text-text-secondary">{body}</p>
                </div>
              </li>
            ))}
          </ol>
          {coverageText && !!accounts?.length && (
            <div className="mt-5 flex flex-col items-start gap-2 border-t border-separator-border pt-4">
              <AgPill tone={gateways.length ? "info" : "warn"}>{gateways.length ? "Available here" : "Not switched on"}</AgPill>
              <p className="m-0 text-body-regular text-text-secondary">{coverageText}</p>
            </div>
          )}
        </AgCard>
      </AgBento>

      <ConnectDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        gateways={gateways}
        ownerId={ownerId}
        onConnected={(a) => {
          setAccounts((list) => [a, ...(list ?? []).filter((x) => x.id !== a.id)]);
          setNotice(t("connect.success", { gateway: t(`gateways.${a.gateway}`) }));
        }}
      />
    </AgPage>
  );
}
