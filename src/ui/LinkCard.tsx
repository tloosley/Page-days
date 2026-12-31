import type { ReactNode } from "react";
import { Link } from "react-router";
import { ForwardIcon } from "./icons";

export function LinkCard({ to, title, children }: { to: string; title: string; children: ReactNode }) {
  return (
    <Link to={to} className="card flex items-center gap-3 py-3 hover:bg-sunken">
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">{title}</span>
        <span className="block text-sm text-muted">{children}</span>
      </span>
      <ForwardIcon className="size-5 shrink-0 text-muted" />
    </Link>
  );
}
