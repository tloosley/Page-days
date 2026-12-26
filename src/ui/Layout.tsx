import { NavLink, Outlet } from "react-router";
import { BooksIcon, ChartIcon, GridIcon } from "./icons";
import { UpdateNotice } from "./UpdateNotice";

const TABS = [
  { to: "/", label: "Today", Icon: GridIcon },
  { to: "/library", label: "Library", Icon: BooksIcon },
  { to: "/stats", label: "Stats", Icon: ChartIcon },
];

export function Layout() {
  return (
    <>
      <UpdateNotice />
      <main className="mx-auto w-full max-w-2xl pt-[env(safe-area-inset-top)] pr-[max(1rem,env(safe-area-inset-right))] pb-[calc(var(--tab-bar)+1rem)] pl-[max(1rem,env(safe-area-inset-left))]">
        <Outlet />
      </main>
      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-10 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)]"
      >
        <ul className="mx-auto flex max-w-2xl">
          {TABS.map(({ to, label, Icon }) => (
            <li key={to} className="flex-1">
              <NavLink
                to={to}
                end={to === "/"}
                className={({ isActive }) =>
                  `flex h-14 flex-col items-center justify-center gap-0.5 text-xs -outline-offset-4 ${
                    isActive ? "font-semibold text-accent" : "text-muted hover:text-ink"
                  }`
                }
              >
                <Icon />
                {label}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
    </>
  );
}
