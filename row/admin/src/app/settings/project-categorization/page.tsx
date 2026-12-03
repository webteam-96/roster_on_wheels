"use client";


import { AgCard } from "@/components/ag/AgUi";
import { toast } from "@/hooks/use-toast";
import { useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { CardContent } from "@/app/settings/_ag/agUiCompat";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Target, Download } from "@/components/icons";
import Link from "next/link";
import ProtectedRoute from "@/components/ProtectedRoute";
import { getModules, getAreasOfFocus } from "@/services/api";
import { exportToCSV } from "@/utils/csvExport";
import RotaryLoader from "@/components/RotaryLoader";

const cards = [
  {
    title: "Area of Focus",
    description: "Manage areas of focus for service projects",
    icon: Target,
    href: "/settings/area-of-focus",
  },
];

export default function ProjectCategorizationPage() {
  const { isSuperAdmin } = useAuth();
  const [exporting, setExporting] = useState(false);

  const handleExportFullReport = async () => {
    setExporting(true);
    try {
      const modules = await getModules();
      const projectModules = modules.filter((m: any) => m.moduleLevel === "club" || m.moduleLevel === "Club");

      const rows: any[] = [];

      for (const mod of projectModules) {
        const areas = await getAreasOfFocus(mod.id);
        if (areas.length === 0) {
          rows.push({ projectType: mod.moduleName, areaOfFocus: "–", active: "Yes" });
          continue;
        }
        for (const aof of areas) {
          rows.push({ projectType: mod.moduleName, areaOfFocus: aof.name, active: aof.isActive ? "Yes" : "No" });
        }
      }

      exportToCSV(rows, "project_categorization_report", [
        { key: "projectType", label: "Project Type" },
        { key: "areaOfFocus", label: "Area of Focus" },
        { key: "active", label: "Active" },
      ]);
    } catch {
      toast({ variant: "destructive", title: "Failed to generate report." });
    } finally {
      setExporting(false);
    }
  };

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

  return (
    <ProtectedRoute>
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="icon" asChild>
              <Link href="/settings" aria-label="Back" title="Back"><ArrowLeft className="h-4 w-4" /></Link>
            </Button>
            <div>
              <h1 className="m-0 text-title-1-medium text-text-primary">Project Categorization</h1>
              <p className="m-0 mt-1 text-body-regular text-text-secondary">Manage areas of focus</p>
            </div>
          </div>
          <Button variant="outline" onClick={handleExportFullReport} disabled={exporting}>
            {exporting ? <RotaryLoader size="sm" /> : <><Download className="mr-2 h-4 w-4" />Export Full Report</>}
          </Button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {cards.map((card) => (
            <Link key={card.href} href={card.href}>
              <AgCard padded={false} className="hover:border-primary/50 hover:shadow-md transition-all cursor-pointer h-full">
                <CardContent className="p-6 flex flex-col items-center text-center gap-3">
                  <div className="flex h-14 w-14 items-center justify-center rounded-full bg-primary/10 text-primary">
                    <card.icon className="h-7 w-7" />
                  </div>
                  <h3 className="text-lg font-semibold text-primary">{card.title}</h3>
                  <p className="text-sm text-text-secondary">{card.description}</p>
                </CardContent>
              </AgCard>
            </Link>
          ))}
        </div>
      </div>
    </ProtectedRoute>
  );
}
