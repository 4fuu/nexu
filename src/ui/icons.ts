// The app's icons: one family, 24×24, 1.75 stroke, round caps and joins,
// drawn black and tinted by `Icon` from a theme token.

const S = (body: string, extra = "") =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="#000" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"${extra}>${body}</svg>`;

const F = (body: string) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="24" height="24" fill="#000">${body}</svg>`;

export const icons = {
  terminal: S(`<path d="M5 7l5 5-5 5"/><path d="M12.5 17H19"/>`),
  stack: S(`<rect x="4" y="9" width="16" height="11" rx="2"/><path d="M6 6h12"/><path d="M8 3h8"/>`),
  stackPlus: S(`<rect x="7" y="9" width="13" height="11" rx="2"/><path d="M9 6h10"/><path d="M11 3h7"/><path d="M4 15v6M1 18h6"/>`),
  eye: S(`<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>`),
  command: S(`<path d="M9 9V6a3 3 0 1 0-3 3h12a3 3 0 1 0-3-3v12a3 3 0 1 0 3-3H6a3 3 0 1 0 3 3V9z"/>`),
  plus: S(`<path d="M12 5v14M5 12h14"/>`),
  close: S(`<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>`),
  splitRight: S(`<rect x="3" y="4.5" width="18" height="15" rx="2.5"/><path d="M12 4.5v15"/>`),
  splitDown: S(`<rect x="3" y="4.5" width="18" height="15" rx="2.5"/><path d="M3 12h18"/>`),
  float: S(`<rect x="8" y="8" width="12.5" height="12.5" rx="2.5"/><path d="M16 5.5V5a1.5 1.5 0 0 0-1.5-1.5H5A1.5 1.5 0 0 0 3.5 5v9.5A1.5 1.5 0 0 0 5 16h.5"/>`),
  zoom: S(`<path d="M14 4h6v6M10 20H4v-6M20 4l-6.5 6.5M4 20l6.5-6.5"/>`),
  unzoom: S(`<path d="M20 10h-6V4M4 14h6v6M14 10l6.5-6.5M10 14l-6.5 6.5"/>`),
  search: S(`<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L20.5 20.5"/>`),
  chevronRight: S(`<path d="M9 5l7 7-7 7"/>`),
  chevronLeft: S(`<path d="M15 5l-7 7 7 7"/>`),
  chevronUp: S(`<path d="M5 15l7-7 7 7"/>`),
  chevronDown: S(`<path d="M5 9l7 7 7-7"/>`),
  chevronUpDown: S(`<path d="M7 9.5l5-5 5 5M7 14.5l5 5 5-5"/>`),
  check: S(`<path d="M4.5 12.5l5 5L19.5 7"/>`, ` stroke-width="2.25"`),
  filter: S(`<circle cx="12" cy="12" r="9.5"/><path d="M7 9h10M9 12.5h6M11 16h2"/>`),
  globe: S(`<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3z"/>`),
  globePlus: S(`<circle cx="13" cy="11" r="8"/><path d="M5 11h16M13 3c2.2 2.3 3.4 5 3.4 8s-1.2 5.7-3.4 8c-2.2-2.3-3.4-5-3.4-8S10.8 5.3 13 3z"/><path d="M4 16v6M1 19h6"/>`),
  folder: S(`<path d="M3.5 7.5A2 2 0 0 1 5.5 5.5h4l2 2.5h7a2 2 0 0 1 2 2v7.5a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z"/>`),
  file: S(`<path d="M14 3.5H7A2 2 0 0 0 5 5.5v13a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8.5z"/><path d="M14 3.5v5h5"/>`),
  gear: S(`<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1A1.7 1.7 0 0 0 4.6 9a1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>`),
  bell: S(`<path d="M18 8.5a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.7 20.5a2 2 0 0 1-3.4 0"/>`),
  bellOff: S(`<path d="M8.6 3.9A6 6 0 0 1 18 8.5c0 4.4 1.2 6.8 2.1 8M6.2 6.2A6 6 0 0 0 6 8.5c0 7-3 9-3 9h14"/><path d="M13.7 20.5a2 2 0 0 1-3.4 0M3 3l18 18"/>`),
  palette: S(`<path d="M12 3a9 9 0 0 0 0 18c1.1 0 1.7-.9 1.4-1.9-.4-1.2.4-2.3 1.7-2.3H17a4 4 0 0 0 4-4C21 7 17 3 12 3z"/><circle cx="7.5" cy="11" r="1.2"/><circle cx="10.5" cy="7" r="1.2"/><circle cx="15" cy="7.5" r="1.2"/>`),
  keyboard: S(`<rect x="2.5" y="6" width="19" height="12" rx="2"/><path d="M6 10h.01M9 10h.01M12 10h.01M15 10h.01M18 10h.01M7 14h10"/>`),
  plug: S(`<path d="M9 2v5M15 2v5M6 7h12v3a6 6 0 0 1-12 0zM12 16v6"/>`),
  hammer: S(`<path d="M14.5 6.5l3 3M4 20l9.5-9.5M13 4l-1.5 1.5 6.5 6.5L19.5 10.5 21 9l-6-6z"/>`),
  server: S(`<rect x="3.5" y="4" width="17" height="7" rx="2"/><rect x="3.5" y="13" width="17" height="7" rx="2"/><path d="M7.5 7.5h.01M7.5 16.5h.01"/>`),
  sun: S(`<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>`),
  moon: S(`<path d="M20.5 14.5A8.5 8.5 0 1 1 9.5 3.5a7 7 0 0 0 11 11z"/>`),
  window: S(`<rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M3 9h18M6.5 6.5h.01M9 6.5h.01"/>`),
  sidebar: S(`<rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M9 4v16"/>`),
  returnKey: S(`<path d="M20 5v6a3 3 0 0 1-3 3H5M9 10l-4 4 4 4"/>`),
  arrowUp: S(`<path d="M12 19V5M6 11l6-6 6 6"/>`),
  arrowDown: S(`<path d="M12 5v14M6 13l6 6 6-6"/>`),
  copy: S(`<rect x="8.5" y="8.5" width="12" height="12" rx="2"/><path d="M15.5 8.5V6A2.5 2.5 0 0 0 13 3.5H6A2.5 2.5 0 0 0 3.5 6v7A2.5 2.5 0 0 0 6 15.5h2.5"/>`),
  info: S(`<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5h.01"/>`),
  question: S(`<circle cx="12" cy="12" r="9"/><path d="M9.5 9.2a2.6 2.6 0 0 1 5 .9c0 1.8-2.5 2.2-2.5 3.9M12 17h.01"/>`),
  refresh: S(`<path d="M20 11a8 8 0 0 0-14.6-4.5L4 8M4 4v4h4M4 13a8 8 0 0 0 14.6 4.5L20 16M20 20v-4h-4"/>`),
  pencil: S(`<path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4z"/>`),
  trash: S(`<path d="M4 7h16M10 11v6M14 11v6M6 7l1 12.5A1.5 1.5 0 0 0 8.5 21h7a1.5 1.5 0 0 0 1.5-1.5L18 7M9 7V4.5A1.5 1.5 0 0 1 10.5 3h3A1.5 1.5 0 0 1 15 4.5V7"/>`),
  dot: F(`<circle cx="12" cy="12" r="5"/>`),
  activity: S(`<path d="M3 12h4l3-8 4 16 3-8h4"/>`),
  stop: F(`<rect x="6" y="6" width="12" height="12" rx="2"/>`),
  warning: S(`<path d="M10.3 3.9L2.4 17.5A2 2 0 0 0 4.1 20.5h15.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9.5v4M12 17h.01"/>`),
  errorCircle: S(`<circle cx="12" cy="12" r="9"/><path d="M15 9l-6 6M9 9l6 6"/>`),
  doneCircle: S(`<circle cx="12" cy="12" r="9"/><path d="M8 12.5l2.7 2.7L16 9.8"/>`),
  hand: S(`<path d="M18 11V6a2 2 0 0 0-4 0M14 10V4a2 2 0 0 0-4 0v2M10 10.5V6a2 2 0 0 0-4 0v8a8 8 0 0 0 8 8h1a7 7 0 0 0 7-7v-4a2 2 0 0 0-4 0"/>`),
  spinner: S(`<path d="M12 3a9 9 0 1 0 9 9"/>`),
  sparkles: S(`<path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8zM19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/>`),
  link: S(`<path d="M10 13.5a4.5 4.5 0 0 0 6.4.4l3-3a4.5 4.5 0 0 0-6.4-6.4l-1.7 1.7M14 10.5a4.5 4.5 0 0 0-6.4-.4l-3 3a4.5 4.5 0 0 0 6.4 6.4l1.7-1.7"/>`),
  qr: S(`<rect x="3.5" y="3.5" width="6" height="6" rx="1"/><rect x="14.5" y="3.5" width="6" height="6" rx="1"/><rect x="3.5" y="14.5" width="6" height="6" rx="1"/><path d="M14.5 14.5h2v2M20.5 14.5v.01M18.5 18.5h2v2M14.5 20.5h2"/>`),
  history: S(`<path d="M3.5 12a8.5 8.5 0 1 0 2.5-6L3.5 8.5M3.5 4v4.5H8"/><path d="M12 7.5V12l3 2"/>`),
  pin: S(`<path d="M15 4.5l4.5 4.5-3 1-4 4 .5 4-1.5 1.5-4-4-4.5 4.5M7.5 12.5l4-4 1-3z"/>`),
  layers: S(`<path d="M12 3l9 5-9 5-9-5z"/><path d="M3 13l9 5 9-5"/>`),
  move: S(`<path d="M5 9l-3 3 3 3M9 5l3-3 3 3M15 19l-3 3-3-3M19 9l3 3-3 3M2 12h20M12 2v20"/>`),
  minus: S(`<path d="M5 12h14"/>`),
  dots: F(`<circle cx="5.5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="18.5" cy="12" r="1.8"/>`),
  clear: S(`<path d="M4 7h16M7 12h10M10 17h4"/>`),
  resetKey: S(`<path d="M3.5 12a8.5 8.5 0 1 0 2.5-6L3.5 8.5M3.5 4v4.5H8"/>`),
} as const;

export type IconName = keyof typeof icons;

const cache = new Map<string, string>();

/** The icon as a `data:` URI an `Image` shows. */
export function iconUri(name: IconName): string {
  let uri = cache.get(name);
  if (!uri) {
    uri = "data:image/svg+xml," + encodeURIComponent(icons[name]);
    cache.set(name, uri);
  }
  return uri;
}
