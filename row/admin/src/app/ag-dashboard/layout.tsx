import { Geist } from "next/font/google";
import AgDashboardLayoutClient from "./AgDashboardLayoutClient";

// The owner's AG design sets Geist; loaded here so only the AG area uses it.
const geist = Geist({ subsets: ["latin"], weight: ["400", "500", "600", "700"], display: "swap" });

export default function AgDashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className={geist.className}>
      <AgDashboardLayoutClient>{children}</AgDashboardLayoutClient>
    </div>
  );
}
