import type { CSSProperties } from "react";
export type IconName = "phone" | "text" | "mail" | "share" | "contact" | "download" | "globe" | "arrow" | "pin" | "copy";
const paths: Record<IconName, React.ReactNode> = {
  phone: <path d="m7 3 3 5-2.5 2.5a17 17 0 0 0 6 6L16 14l5 3c0 2-1.5 4-4 4C10 21 3 14 3 7c0-2.5 2-4 4-4Z" />,
  text: <><path d="M21 11c0 5-4 8-9 8a11 11 0 0 1-4-.7L3 21l1.7-5C3.6 14.5 3 13 3 11c0-4.4 4-8 9-8s9 3.6 9 8Z" /><path d="M8 11h.01M12 11h.01M16 11h.01" strokeWidth="2.7" /></>,
  mail: <><rect x="2" y="4" width="20" height="16" rx="1.5" /><path d="m3 5 9 8 9-8" /></>,
  share: <><path d="M7 9H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-9a2 2 0 0 0-2-2h-2M12 15V2m-5 5 5-5 5 5" /></>,
  contact: <><rect x="5" y="2" width="17" height="20" rx="2" /><path d="M2 6h5M2 11h5M2 16h5" /><circle cx="13.5" cy="8" r="2.5" /><path d="M9 18v-1a4.5 4.5 0 0 1 9 0v1Z" /></>,
  download: <path d="M12 2v13m-5-5 5 5 5-5M3 16v5h18v-5" />,
  globe: <><circle cx="12" cy="12" r="10" /><ellipse cx="12" cy="12" rx="4.5" ry="10" /><path d="M2 12h20M4 6.5a18 18 0 0 0 16 0M4 17.5a18 18 0 0 1 16 0" /></>,
  arrow: <path d="m9 4 8 8-8 8" />,
  pin: <><path d="M20 10c0 6-8 13-8 13S4 16 4 10a8 8 0 1 1 16 0Z" /><circle cx="12" cy="10" r="3" /></>,
  copy: <><rect x="8" y="8" width="13" height="13" rx="2" /><path d="M16 8V3H3v13h5" /></>,
};
export function Icon({ name, style }: { name: IconName; style?: CSSProperties }) {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false" style={style}>{paths[name]}</svg>;
}
