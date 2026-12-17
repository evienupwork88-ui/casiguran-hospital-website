import type { ButtonHTMLAttributes } from "react";

type AdminButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "danger" | "ghost";
};

const variants: Record<NonNullable<AdminButtonProps["variant"]>, string> = {
  primary: "bg-violet-700 text-white hover:bg-violet-800 focus-visible:outline-violet-700",
  secondary: "border border-violet-200 bg-white text-violet-800 hover:bg-violet-50 focus-visible:outline-violet-700",
  danger: "bg-red-700 text-white hover:bg-red-800 focus-visible:outline-red-700",
  ghost: "text-violet-800 hover:bg-violet-50 focus-visible:outline-violet-700",
};

export function AdminButton({ variant = "primary", className = "", ...props }: AdminButtonProps) {
  return (
    <button
      className={`inline-flex min-h-9 items-center justify-center gap-2 rounded-lg px-3.5 py-2 text-sm font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:opacity-50 ${variants[variant]} ${className}`}
      {...props}
    />
  );
}
