"use client";
import { AgCard, AgSectionHead } from "@/components/ag/AgUi";

/**
 * SuperAdmin › Wallet.
 * --------------------------------------------------------------------------
 * One place for email credits:
 *   • Offline button — Super Admin gives credits by hand (the former Settings › Credit Management).
 *   • Online button  — Club Wallet / District Wallet / Reports (club-website pricing, shareable
 *                      credit top-up links, purchase reports).
 *   • Otherwise, always on screen: every credit entry, Offline and Online, in one list.
 */

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { RiCloseLine, RiGlobalLine, RiHandCoinLine } from "@remixicon/react";
import { Button as BButton } from "@/components/base/buttons/button";
import { SaHeader } from "@/app/settings/_ag/SaParts";
import ProtectedRoute from "@/components/ProtectedRoute";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/app/settings/_ag/agUiCompat";
import PricingRemindersTab from "./PricingRemindersTab";
import DistrictWalletTab from "./DistrictWalletTab";
import WalletReportsTab from "./WalletReportsTab";
import AllCreditsList from "./AllCreditsList";
import CreditManagementPanel from "../credit-management/CreditManagementPanel";

type View = "" | "offline" | "online";
const VIEWS: View[] = ["offline", "online"];

function WalletContent() {
  const params = useSearchParams();
  const initial = params.get("view");
  const [view, setView] = useState<View>(VIEWS.includes(initial as View) ? (initial as View) : "");
  const [refreshKey, setRefreshKey] = useState(0);

  const toggle = (v: Exclude<View, "">) => setView((cur) => (cur === v ? "" : v));

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-6">
      <SaHeader title="Wallet" lead="Email credits given offline or bought online, and club website pricing."
        actions={<>
          <BButton variant={view === "offline" ? "primary" : "secondary"} leadingIcon={RiHandCoinLine} aria-pressed={view === "offline"} onClick={() => toggle("offline")}>Offline</BButton>
          <BButton variant={view === "online" ? "primary" : "secondary"} leadingIcon={RiGlobalLine} aria-pressed={view === "online"} onClick={() => toggle("online")}>Online</BButton>
        </>} />

      {view !== "" && (
        <AgCard>
          <AgSectionHead
            title={view === "offline" ? "Offline credit: given by Super Admin" : "Online: wallet, top-up links and purchase reports"}
            action={<BButton variant="ghost" size="small" leadingIcon={RiCloseLine} onClick={() => setView("")}>Close</BButton>} />
          {view === "offline" ? (
            <CreditManagementPanel embedded onChanged={() => setRefreshKey((k) => k + 1)} />
          ) : (
            <Tabs defaultValue="club" className="space-y-4">
              <TabsList>
                <TabsTrigger value="club">Club Wallet</TabsTrigger>
                <TabsTrigger value="district">District Wallet</TabsTrigger>
                <TabsTrigger value="reports">Reports</TabsTrigger>
              </TabsList>
              <TabsContent value="club"><PricingRemindersTab /></TabsContent>
              <TabsContent value="district"><DistrictWalletTab /></TabsContent>
              <TabsContent value="reports"><WalletReportsTab /></TabsContent>
            </Tabs>
          )}
        </AgCard>
      )}

      <AgCard>
        <AgSectionHead title="All email credits" hint="Every credit entry for clubs and districts: Offline (given by Super Admin) and Online (bought by the club or district)." />
        <AllCreditsList refreshKey={refreshKey} />
      </AgCard>
    </div>
  );
}

export default function WalletPage() {
  return (
    <ProtectedRoute>
      <Suspense fallback={null}>
        <WalletContent />
      </Suspense>
    </ProtectedRoute>
  );
}
