"use client";

import { useState, useEffect } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { ClubDashboard, ModuleComingSoonInfo } from "@/types/module";
import { WeblinkTree } from "@/types/weblink";
import { getClubDashboard, getWeblinkTree, getClubCreditBalance, getModulesComingSoon, getClubWebsiteStatus, getClubPendingOfflineApprovals, type WebsiteStatusInfo } from "@/services/api";
import AlertModal from "@/components/AlertModal";
import { ClipboardCheck } from "@/components/icons";
import WebsiteStatusPill from "@/components/WebsiteStatusPill";
import { ButtonLink } from "@/components/base/buttons/button";
import { RiArrowLeftLine } from "@remixicon/react";
import { AgError, AgPage } from "@/components/ag/AgUi";
import { SaEmpty } from "@/components/sa/SaModuleKit";
import { AgHero, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";

import { Building2, ExternalLink, FileText, ChevronDown, ChevronUp, Image as ImageIcon } from "@/components/icons";

import DashboardModuleGrid from "@/components/DashboardModuleGrid";
import { useRouter } from "@/lib/curtainRouter";
import ProtectedRoute from "@/components/ProtectedRoute";
import { useAuth } from "@/contexts/AuthContext";
import { safeReturnPath } from "@/lib/returnUrl";
import { ListPageSkeleton } from "@/components/row/AppKit";

export default function ClubDashboardPage() {
  const params = useParams();
  const searchParams = useSearchParams();
  // ?returnTo=/some/path overrides the default back URL — used by Settings →
  // Global Search and any other entry point that wants the back button to
  // return to its own page.
  const returnTo = safeReturnPath(searchParams.get("returnTo"));
  const clubId = Number(params.id);
  const districtId = searchParams.get("districtId");
  const router = useRouter();
  const { user, isSuperAdmin, isAdmin } = useAuth();
  const [data, setData] = useState<ClubDashboard | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [navigatingModule, setNavigatingModule] = useState<string | null>(null);
  const [weblinkTree, setWeblinkTree] = useState<WeblinkTree[]>([]);
  const [expandedWeblinks, setExpandedWeblinks] = useState<Set<number>>(new Set());
  const [creditBalance, setCreditBalance] = useState<{ emailRemaining: number } | null>(null);
  const [websiteStatus, setWebsiteStatus] = useState<WebsiteStatusInfo | null>(null);
  const [comingSoonList, setComingSoonList] = useState<ModuleComingSoonInfo[]>([]);
  const [pendingApprovals, setPendingApprovals] = useState<Array<{ duesId: number; purpose: string; pendingCount: number }>>([]);
  const [pendingDialogOpen, setPendingDialogOpen] = useState(false);
  // SuperAdmin always bypasses Coming Soon. Other roles see the placeholder for any module flagged in module_master.
  const comingSoonModules = isSuperAdmin
    ? []
    : comingSoonList.filter((m) => m.isComingSoon).map((m) => m.moduleKey);
  const comingSoonDates: Record<string, string | null> = isSuperAdmin
    ? {}
    : Object.fromEntries(comingSoonList.filter((m) => m.isComingSoon).map((m) => [m.moduleKey, m.comingSoonDate]));
  const canManage = isSuperAdmin || isAdmin;

  const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000";

  useEffect(() => {
    async function fetchDashboard() {
      try {
        const [result, csList] = await Promise.all([getClubDashboard(clubId), getModulesComingSoon().catch(() => [])]);
        setData(result);
        setComingSoonList(csList);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load dashboard");
      } finally {
        setLoading(false);
      }
    }
    fetchDashboard();
  }, [clubId]);

  useEffect(() => {
    async function fetchCredits() {
      try {
        const balance = await getClubCreditBalance(clubId);
        setCreditBalance(balance);
      } catch {
        // silently ignore
      }
      try {
        setWebsiteStatus(await getClubWebsiteStatus(clubId));
      } catch {
        // silently ignore
      }
    }
    fetchCredits();
  }, [clubId]);

  useEffect(() => {
    async function fetchWeblinks() {
      try {
        const tree = await getWeblinkTree(clubId);
        setWeblinkTree(tree);
      } catch {
        // silently ignore — weblinks sidebar just won't show
      }
    }
    fetchWeblinks();
  }, [clubId]);

  // Pending offline payment approvals — shows a popup on dashboard load if any
  // membership_dues records for this club have at least one pending offline
  // payment. OK → jump straight to the dues edit screen so the admin can act.
  // Only Admin / SuperAdmin can approve, so non-admins skip the fetch.
  useEffect(() => {
    if (!canManage) return;
    let cancelled = false;
    (async () => {
      try {
        const list = await getClubPendingOfflineApprovals(clubId);
        if (cancelled) return;
        if (Array.isArray(list) && list.length > 0) {
          setPendingApprovals(list);
          setPendingDialogOpen(true);
        }
      } catch {
        // silently ignore — popup is a nudge, not critical
      }
    })();
    return () => { cancelled = true; };
  }, [clubId, canManage]);

  const toggleWeblinkExpand = (id: number) => {
    setExpandedWeblinks((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleWeblinkClick = (w: WeblinkTree) => {
    if (w.linkType === "URL" && w.linkUrl) {
      window.open(w.linkUrl, "_blank", "noopener,noreferrer");
    } else if (w.linkType === "PDF" && w.pdfPath) {
      window.open(`${API_BASE_URL}${w.pdfPath}`, "_blank", "noopener,noreferrer");
    } else if (w.children && w.children.length > 0) {
      toggleWeblinkExpand(w.id);
    }
  };

  const renderWeblinkChildren = (children: WeblinkTree[], depth: number = 1) => (
    <div className={`space-y-1 ${depth === 1 ? "ml-3" : "ml-6"}`}>
      {children.map((child) => (
        <div key={child.id}>
          <button
            onClick={() => handleWeblinkClick(child)}
            className="flex items-center gap-2 w-full text-left px-2 py-1.5 rounded hover:bg-background-tertiary-default text-sm transition-colors"
          >
            {child.logoPath ? (
              <img src={`${API_BASE_URL}${child.logoPath}`} alt="" className="h-5 w-5 rounded object-cover shrink-0" />
            ) : (
              <div className="h-5 w-5 rounded bg-background-tertiary-default flex items-center justify-center shrink-0">
                <ImageIcon className="h-3 w-3 text-text-tertiary" />
              </div>
            )}
            <span className="flex-1 truncate">{child.title}</span>
            {child.linkType === "URL" && <ExternalLink className="h-3 w-3 text-text-tertiary shrink-0" />}
            {child.linkType === "PDF" && <FileText className="h-3 w-3 text-text-tertiary shrink-0" />}
            {child.children && child.children.length > 0 && (
              expandedWeblinks.has(child.id)
                ? <ChevronUp className="h-3 w-3 text-text-tertiary shrink-0" />
                : <ChevronDown className="h-3 w-3 text-text-tertiary shrink-0" />
            )}
          </button>
          {child.children && child.children.length > 0 && expandedWeblinks.has(child.id) && (
            renderWeblinkChildren(child.children, depth + 1)
          )}
        </div>
      ))}
    </div>
  );

  // When navigating to a sub-module, append the current URL's districtId +
  // returnTo so the chain back to the original entry point (e.g. Global Search)
  // stays intact across one or more hops. Returns "" if nothing to forward.
  const buildModuleQs = (): string => {
    const params = new URLSearchParams();
    if (districtId) params.set("districtId", districtId);
    const returnTo = searchParams.get("returnTo");
    if (returnTo) params.set("returnTo", returnTo);
    const q = params.toString();
    return q ? `?${q}` : "";
  };
  const qs = buildModuleQs();

  const handleModuleClick = (moduleKey: string, routeUrl: string | null) => {
    if (navigatingModule) return;
    // External URL (module hosted on another site)
    if (routeUrl && routeUrl.startsWith("http")) {
      const url = routeUrl.replace("{memberId}", String(user?.memberId || ""));
      window.location.href = url;
      return;
    }
    // Internal navigation
    if (moduleKey === "directory") {
      setNavigatingModule(moduleKey);
      router.push(`/clubs/${clubId}/members${qs}`);
    } else if (moduleKey === "past_presidents") {
      setNavigatingModule(moduleKey);
      router.push(`/clubs/${clubId}/past-presidents${qs}`);
    } else if (moduleKey === "board_of_directors") {
      setNavigatingModule(moduleKey);
      router.push(`/clubs/${clubId}/board-of-directors${qs}`);
    } else if (moduleKey === "website_data") {
      setNavigatingModule(moduleKey);
      router.push(`/clubs/${clubId}/website-data${qs}`);
    } else if (moduleKey === "rotary_network") {
      setNavigatingModule(moduleKey);
      router.push(`/clubs/${clubId}/rotary-network${qs}`);
    } else if (moduleKey === "club_service") {
      setNavigatingModule(moduleKey);
      router.push(`/clubs/${clubId}/club-service${qs}`);
    } else if (moduleKey === "vocational_service") {
      setNavigatingModule(moduleKey);
      router.push(`/clubs/${clubId}/vocational-service${qs}`);
    } else if (moduleKey === "international_service") {
      setNavigatingModule(moduleKey);
      router.push(`/clubs/${clubId}/international-service${qs}`);
    } else if (moduleKey === "new_generation_service") {
      setNavigatingModule(moduleKey);
      router.push(`/clubs/${clubId}/new-generation-service${qs}`);
    } else if (moduleKey === "public_image_initiative") {
      setNavigatingModule(moduleKey);
      router.push(`/clubs/${clubId}/public-image-initiative${qs}`);
    } else if (moduleKey === "upcoming_events") {
      setNavigatingModule(moduleKey);
      router.push(`/clubs/${clubId}/upcoming-events${qs}`);
    } else if (moduleKey === "announcements") {
      setNavigatingModule(moduleKey);
      router.push(`/clubs/${clubId}/announcements${qs}`);
    } else if (moduleKey === "newsletters") {
      setNavigatingModule(moduleKey);
      router.push(`/clubs/${clubId}/newsletters${qs}`);
    } else if (moduleKey === "documents") {
      setNavigatingModule(moduleKey);
      router.push(`/clubs/${clubId}/documents${qs}`);
    } else if (moduleKey === "greetings") {
      setNavigatingModule(moduleKey);
      router.push(`/clubs/${clubId}/greetings${qs}`);
    } else if (moduleKey === "attendance") {
      setNavigatingModule(moduleKey);
      router.push(`/clubs/${clubId}/attendance${qs}`);
    } else if (moduleKey === "club_monthly_report") {
      setNavigatingModule(moduleKey);
      router.push(`/clubs/${clubId}/club-monthly-report${qs}`);
    } else if (moduleKey === "ocv_gov") {
      setNavigatingModule(moduleKey);
      router.push(`/clubs/${clubId}/ocv-gov${qs}`);
    } else if (moduleKey === "club_report" || moduleKey === "reports") {
      setNavigatingModule(moduleKey);
      router.push(`/clubs/${clubId}/club-report${qs}`);
    } else if (moduleKey === "district_citation" || moduleKey === "citation") {
      setNavigatingModule(moduleKey);
      router.push(`/clubs/${clubId}/citation${qs}`);
    } else if (moduleKey === "trf_contribution") {
      setNavigatingModule(moduleKey);
      router.push(`/clubs/${clubId}/trf${qs}`);
    } else if (["community_service"].includes(moduleKey)) {
      setNavigatingModule(moduleKey);
      // projects route needs `?module=`; merge with the forwarded qs so districtId
      // + returnTo also ride along.
      router.push(`/clubs/${clubId}/projects?module=${moduleKey}${qs ? `&${qs.slice(1)}` : ""}`);
    } else if (moduleKey === "weblinks" || moduleKey === "web_links") {
      // DB seed uses key "web_links" (with underscore) — check both for safety.
      setNavigatingModule(moduleKey);
      router.push(`/clubs/${clubId}/weblinks${qs}`);
    } else if (moduleKey === "sub_groups") {
      setNavigatingModule(moduleKey);
      router.push(`/clubs/${clubId}/sub-groups${qs}`);
    } else if (moduleKey === "event_payment_links" || moduleKey === "online_event_link") {
      setNavigatingModule(moduleKey);
      router.push(`/clubs/${clubId}/event-payment-links${qs}`);
    } else if (moduleKey === "membership_dues") {
      setNavigatingModule(moduleKey);
      router.push(`/clubs/${clubId}/membership-dues${qs}`);
    } else if (moduleKey === "mass_email") {
      setNavigatingModule(moduleKey);
      router.push(`/clubs/${clubId}/mass-emails${qs}`);
    }
    // Other modules: future implementation
  };

  const totalPending = pendingApprovals.reduce((s, r) => s + (r.pendingCount || 0), 0);
  const allModules = data?.moduleGroups.flatMap((g) => g.modules) ?? [];
  const moduleCount = allModules.length;
  const soonCount = allModules.filter((m) => comingSoonModules.includes(m.moduleKey)).length;
  const firstPending = pendingApprovals[0];

  return (
    <ProtectedRoute>
      <AlertModal
        open={pendingDialogOpen}
        onOpenChange={setPendingDialogOpen}
        icon={ClipboardCheck}
        iconClassName="text-status-yellow-text"
        title="Offline payment approvals pending"
        description={
          firstPending
            ? `${totalPending} offline payment${totalPending === 1 ? "" : "s"} waiting for your approval across ${pendingApprovals.length} dues record${pendingApprovals.length === 1 ? "" : "s"}.${firstPending.purpose ? ` Open "${firstPending.purpose}" now?` : " Open the first one now?"}`
            : ""
        }
        confirmLabel="OK, review now"
        confirmClassName="bg-text-primary text-text-white hover:bg-text-primary"
        onConfirm={() => {
          setPendingDialogOpen(false);
          if (firstPending) {
            router.push(`/clubs/${clubId}/membership-dues/${firstPending.duesId}/members`);
          }
        }}
        cancelLabel="Cancel"
        onCancel={() => setPendingDialogOpen(false)}
      />
      <AgPage>
        {isSuperAdmin && (
          <div>
            <ButtonLink
              href={returnTo ?? (districtId ? `/districts/${districtId}/clubs` : "/clubs")}
              variant="secondary"
              size="small"
              leadingIcon={RiArrowLeftLine}
            >
              Back
            </ButtonLink>
          </div>
        )}
        <AgHero
          chips={
            <>
              <HeroChip>{data?.districtNumber ? `District ${data.districtNumber}` : "Club"}</HeroChip>
              {isSuperAdmin && <HeroChip>Super Admin view</HeroChip>}
              {websiteStatus && <WebsiteStatusPill status={websiteStatus} kind="club" />}
            </>
          }
          title={data ? data.clubName : "Club Dashboard"}
          lead="Every module this club uses, grouped the way its admins see them. Open one to manage its records."
        >
          <HeroTile label="Modules" value={data ? moduleCount : "-"} sub={data ? `in ${data.moduleGroups.length} groups` : undefined} />
          <HeroTile label="Coming soon" value={data ? soonCount : "-"} sub="not open yet" />
          <HeroTile label="Email credits" value={creditBalance ? creditBalance.emailRemaining.toLocaleString() : "-"} sub={creditBalance && creditBalance.emailRemaining <= 0 ? "none left" : "remaining"} />
          <HeroTile label="Offline payments" value={totalPending} sub={totalPending ? "waiting for approval" : "nothing waiting"} />
        </AgHero>

        {loading && (
          <ListPageSkeleton />
        )}

        {error && <AgError message={error} />}

        {!loading && !error && data && data.moduleGroups.length === 0 && (
          <SaEmpty
            icon={Building2}
            title="No modules assigned"
            body="This club has no modules switched on yet. Assign modules to the club in Club modules, then they appear here grouped the way its admins see them."
            action={isSuperAdmin ? <ButtonLink href="/admin/club-modules" variant="secondary">Open club modules</ButtonLink> : undefined}
          />
        )}

        {!loading && !error && data && data.moduleGroups.length > 0 && (
          <DashboardModuleGrid
            moduleGroups={data.moduleGroups}
            navigatingModule={navigatingModule}
            onModuleClick={handleModuleClick}
            comingSoonModules={comingSoonModules}
            comingSoonDates={comingSoonDates}
          />
        )}
      </AgPage>
    </ProtectedRoute>
  );
}
