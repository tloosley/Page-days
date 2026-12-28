import type { ReactNode } from "react";

export function Stat({
  label,
  value,
  unit,
  children,
}: {
  label: string;
  value: string;
  unit: string;
  children?: ReactNode;
}) {
  return (
    <div className="card flex flex-col px-2.5 py-3 sm:px-3">
      <dt className="text-sm text-muted">{label}</dt>
      <dd>
        <span className="block text-xl font-semibold tracking-tight min-[360px]:text-2xl">{value}</span>
        <span className="block text-sm text-muted">{unit}</span>
        {children && <div className="mt-2">{children}</div>}
      </dd>
    </div>
  );
}
