import type { TableHTMLAttributes } from "react";

export function AdminTable({ className = "", ...props }: TableHTMLAttributes<HTMLTableElement>) {
  return (
    <div className="overflow-x-auto rounded-xl border border-violet-200 bg-white">
      <table className={`w-full text-left text-sm ${className}`} {...props} />
    </div>
  );
}
