import { Avatar } from "@/components/base/avatar/avatar";
import { cx } from "@/utils/cx";

/** Club initials on a BoardUI Avatar ("Rotary Club of Thane City View" -> "TC"); `lead` paints it blue. */
export function AgClubMark({ name, lead = false, size = 44 }: { name: string; lead?: boolean; size?: number }) {
  const initials = name
    .replace(/^rotary\s+club\s+of\s+/i, "")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join("");
  // BoardUI's largest avatar is 36px; bigger marks keep its recipe at the requested size.
  const big = size > 36;
  return (
    <Avatar
      aria-hidden
      size={size <= 24 ? "sm" : size <= 32 ? "md" : "lg"}
      color={lead ? "blue" : "neutral"}
      initials={initials || "RC"}
      className={cx(big && "text-headline-semibold")}
      style={big ? { width: size, height: size } : undefined}
    />
  );
}
