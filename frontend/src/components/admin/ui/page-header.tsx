import type { HTMLAttributes, ReactNode } from "react";

type AdminPageHeaderProps = HTMLAttributes<HTMLDivElement> & {
  eyebrow?: string;
  title: string;
  description?: ReactNode;
  actions?: ReactNode;
};

export function AdminPageHeader({
  eyebrow,
  title,
  description,
  actions,
  className = "",
  ...props
}: AdminPageHeaderProps) {
  return (
    <div className={`flex min-w-0 flex-1 items-center justify-between gap-4 ${className}`} {...props}>
      <div className="min-w-0">
        {eyebrow ? <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-violet-700">{eyebrow}</p> : null}
        <h1 className="break-words text-lg font-semibold leading-tight tracking-[-0.03em] text-slate-900 sm:text-xl">{title}</h1>
        {description ? <p className="mt-1 text-sm leading-5 text-slate-600">{description}</p> : null}
      </div>
      {actions ? <div className="flex shrink-0 items-center gap-2">{actions}</div> : null}
    </div>
  );
}
