"use client";


import { AgCard } from "@/components/ag/AgUi";
import { useAuth } from "@/contexts/AuthContext";
import { CardContent } from "@/app/settings/_ag/agUiCompat";
import { Button } from "@/components/ui/button";
import { ArrowLeft, FolderOpen, LayoutGrid, Building2 } from "@/components/icons";
import Link from "next/link";
import ProtectedRoute from "@/components/ProtectedRoute";

const moduleCards = [
  {
    title: "Module Categories",
    description: "Manage module categories",
    icon: FolderOpen,
    href: "/admin/module-categories",
  },
  {
    title: "Modules",
    description: "Manage system modules",
    icon: LayoutGrid,
    href: "/admin/modules",
  },
  {
    title: "District Modules",
    description: "Assign modules to districts",
    icon: Building2,
    href: "/admin/district-modules",
  },
  {
    title: "Club Modules",
    description: "Assign modules to clubs",
    icon: Building2,
    href: "/admin/club-modules",
  },
];

export default function ModuleMasterPage() {
  const { isSuperAdmin } = useAuth();

  if (!isSuperAdmin) {
    return (
      <ProtectedRoute>
        <div className="flex flex-col items-center justify-center py-20">
          <h3 className="m-0 text-headline-medium text-text-primary">Access Denied</h3>
          <p className="text-text-secondary mt-2">Only SuperAdmin can access this page.</p>
        </div>
      </ProtectedRoute>
    );
  }

  return (
    <ProtectedRoute>
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-6">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" asChild>
            <Link href="/settings" aria-label="Back" title="Back"><ArrowLeft className="h-4 w-4" /></Link>
          </Button>
          <div>
            <h1 className="m-0 text-title-1-medium text-text-primary">Module Master</h1>
            <p className="m-0 mt-1 text-body-regular text-text-secondary">Manage modules, categories & assignments</p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {moduleCards.map((card) => (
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
