import { useEffect, useRef, type ReactNode } from "react";
import { Link, NavigationType, useLocation, useNavigationType } from "react-router";
import { BackIcon, GearIcon } from "./icons";

/** A screen's heading, and the title, focus and scroll changes that come with arriving at it. */
export function Page({
  title,
  subtitle,
  back,
  children,
}: {
  title: string;
  subtitle?: string;
  back?: { to: string; label: string };
  children: ReactNode;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  const isFirstPage = useLocation().key === "default";
  const navigation = useNavigationType();

  useEffect(() => {
    document.title = title === "Today" ? "Page Days" : `${title} · Page Days`;
  }, [title]);

  useEffect(() => {
    if (isFirstPage) return;
    if (navigation !== NavigationType.Pop) window.scrollTo(0, 0);
    heading.current?.focus({ preventScroll: true });
  }, [isFirstPage, navigation]);

  return (
    <>
      <header className="flex items-start justify-between gap-2 pt-3 pb-4">
        {back && (
          <Link to={back.to} className="icon-btn -ml-3" aria-label={back.label}>
            <BackIcon />
          </Link>
        )}
        <div className="min-w-0 flex-1 py-1.5">
          <h1 ref={heading} tabIndex={-1} className="text-2xl font-semibold tracking-tight">
            {title}
          </h1>
          {subtitle && <p className="text-muted">{subtitle}</p>}
        </div>
        {!back && (
          <Link to="/settings" className="icon-btn -mr-2" aria-label="Settings">
            <GearIcon />
          </Link>
        )}
      </header>
      {children}
    </>
  );
}
