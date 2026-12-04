import AgTabSwap from "@/components/ag/AgTabSwap";

// The old Dashboard tabs are menu pages of their own now (side menu change, 4 Dec); old URLs redirect (next.config.mjs).
export default function DashboardSectionLayout({ children }: { children: React.ReactNode }) {
  return <AgTabSwap>{children}</AgTabSwap>;
}
