"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { platformMoneyAllowed } from "@/lib/events/money";
import { useAuth } from "@/contexts/AuthContext";

/** Section links of one Events org (a district or club). */
export default function OrgNav({ orgId }: { orgId: string }) {
  const pathname = usePathname() ?? "";
  const { isSuperAdmin } = useAuth();
  const base = `/events/org/${orgId}`;
  const items = [
    { to: base, label: "Events" },
    { to: `${base}/groups`, label: "Event groups" },
    // Events lists deleted events only on a platform route the bridge opens to ROW SuperAdmins alone.
    ...(isSuperAdmin ? [{ to: `${base}/recycle-bin`, label: "Recycle bin" }] : []),
    ...(platformMoneyAllowed(isSuperAdmin) ? [{ to: `${base}/fees`, label: "Fee rules" }] : []),
  ];
  return (
    <nav className="flex flex-wrap gap-1 border-b border-[color:var(--row-line)]" aria-label="Events sections">
      <Link href="/events/manage" className="px-3 py-2 text-sm text-muted-foreground hover:text-foreground">All districts and clubs</Link>
      {items.map((i) => (
        <Link
          key={i.to}
          href={i.to}
          className={cn(
            "-mb-px border-b-2 px-3 py-2 text-sm font-medium",
            pathname === i.to ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground",
          )}
        >
          {i.label}
        </Link>
      ))}
    </nav>
  );
}
