import type { HTMLAttributes } from "react";

type AdminBadgeProps = HTMLAttributes<HTMLSpanElement> & {
  variant?: "neutral" | "brand" | "success" | "warning" | "danger";
};

const badgeVariants: Record<NonNullable<AdminBadgeProps["variant"]>, string> = {
  neutral: "bg-slate-100 text-slate-700",
  brand: "bg-violet-100 text-violet-800",
  success: "bg-emerald-100 text-emerald-800",
  warning: "bg-amber-100 text-amber-900",
  danger: "bg-red-100 text-red-800",
};

export function AdminBadge({ variant = "neutral", className = "", ...props }: AdminBadgeProps) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold leading-4 ${badgeVariants[variant]} ${className}`}
      {...props}
    />
  );
}
