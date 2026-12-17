import type { HTMLAttributes } from "react";

export function AdminCard({ className = "", ...props }: HTMLAttributes<HTMLElement>) {
  return (
    <section
      className={`rounded-xl border border-violet-200 bg-white p-4 shadow-[0_4px_16px_rgba(37,27,88,0.04)] sm:p-5 ${className}`}
      {...props}
    />
  );
}
