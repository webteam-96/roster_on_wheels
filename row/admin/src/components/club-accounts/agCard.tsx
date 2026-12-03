// Club accounts panels in the AG look (owner 3 Dec): the old Card / CardContent names, drawn as a BoardUI hairline card.
import type { ReactNode } from "react";
import { AgCard } from "@/components/ag/AgUi";

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return <AgCard padded={false} className={className}>{children}</AgCard>;
}

export function CardContent({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={className}>{children}</div>;
}
