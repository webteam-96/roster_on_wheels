import DashboardTabs from "./dashboardTabs";
import AgTabSwap from "@/components/ag/AgTabSwap";

// The tab bar stays still; only the tab content crossfades (AgShell treats this section as tabbed).
export default function DashboardSectionLayout({ children }: { children: React.ReactNode }) {
  return (
    <div>
      <DashboardTabs />
      <AgTabSwap>{children}</AgTabSwap>
    </div>
  );
}
