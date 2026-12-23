import type { TableHTMLAttributes } from "react";

type AdminTableProps = TableHTMLAttributes<HTMLTableElement> & {
  wrapperClassName?: string;
};

export function AdminTable({ className = "", wrapperClassName = "overflow-x-auto", ...props }: AdminTableProps) {
  return (
    <div className={`rounded-xl border border-violet-200 bg-white ${wrapperClassName}`}>
      <table className={`w-full text-left text-sm ${className}`} {...props} />
    </div>
  );
}
