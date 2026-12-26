import type { ReactNode } from "react";

function icon(paths: ReactNode) {
  return function Icon({ className = "size-6" }: { className?: string }) {
    return (
      <svg
        className={className}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        {paths}
      </svg>
    );
  };
}

export const GridIcon = icon(
  <>
    <rect x="4" y="4" width="6.5" height="6.5" rx="1.5" />
    <rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5" />
    <rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5" />
    <rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5" />
  </>,
);
export const BooksIcon = icon(
  <>
    <rect x="4" y="4" width="4" height="16" rx="1" />
    <rect x="8" y="7" width="4" height="13" rx="1" />
    <path d="m13.6 7.8 3-.9 3.6 12.2-3 .9z" />
  </>,
);
export const ChartIcon = icon(<path d="M5 20v-7M12 20V5M19 20v-11" />);
export const GearIcon = icon(
  <>
    <circle cx="12" cy="12" r="3" />
    <path d="M10.6 3.5h2.8l.5 2.3 1.6.7 2-1.3 2 2-1.3 2 .7 1.6 2.3.5v2.8l-2.3.5-.7 1.6 1.3 2-2 2-2-1.3-1.6.7-.5 2.3h-2.8l-.5-2.3-1.6-.7-2 1.3-2-2 1.3-2-.7-1.6-2.3-.5v-2.8l2.3-.5.7-1.6-1.3-2 2-2 2 1.3 1.6-.7z" />
  </>,
);
export const PlusIcon = icon(<path d="M12 5v14M5 12h14" />);
export const CloseIcon = icon(<path d="m6 6 12 12M18 6 6 18" />);
export const BackIcon = icon(<path d="m15 5-7 7 7 7" />);
export const ForwardIcon = icon(<path d="m9 5 7 7-7 7" />);
export const EditIcon = icon(<path d="m4 20 1-4.5L16.5 4a2.1 2.1 0 0 1 3 3L8 18.8zM14.5 6l3.5 3.5" />);
export const DeleteIcon = icon(<path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 12.5h9l1-12.5M10 11v5M14 11v5" />);

export const TickIcon = icon(<path d="m5 12.5 4.5 4.5L19 7.5" pathLength="1" />);

/** `fill` is how much of the star is filled: none, half or all. */
export function StarIcon({ fill }: { fill: 0 | 0.5 | 1 }) {
  return (
    <svg className="size-7" viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="m12 3.8 2.5 5.2 5.7.8-4.1 4 1 5.7-5.1-2.7-5.1 2.7 1-5.7-4.1-4 5.7-.8z"
        fill={fill === 1 ? "currentColor" : "none"}
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      {fill === 0.5 && (
        <path d="M12 3.8v13l-5.1 2.7 1-5.7-4.1-4 5.7-.8z" fill="currentColor" />
      )}
    </svg>
  );
}
