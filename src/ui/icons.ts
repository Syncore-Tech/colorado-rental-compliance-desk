/** Inline SVG icons, 24px grid. Decorative: always paired with visible text or a label. */
import { Html } from './html';

const PATHS = {
  overview: '<path d="M4 4h7v9H4zM13 4h7v5h-7zM13 11h7v9h-7zM4 15h7v5H4z"/>',
  file: '<path d="M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l3.5 2"/>',
  archive: '<path d="M3.5 4.5h17v4h-17zM5 8.5v11h14v-11M10 12.5h4"/>',
  book: '<path d="M12 6.5C10 5 7 4.5 3.5 4.5v13c3.5 0 6.5.5 8.5 2 2-1.5 5-2 8.5-2v-13c-3.5 0-6.5.5-8.5 2zM12 6.5v13"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  alert: '<path d="M12 4L2.8 19.5h18.4zM12 10v4.5M12 17v.2"/>',
  info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5M12 8v.2"/>',
  print: '<path d="M7 9V3.5h10V9M7 17.5H4V9h16v8.5h-3M7 14.5h10v6H7z"/>',
  download: '<path d="M12 4v11M7.5 10.5L12 15l4.5-4.5M4.5 19.5h15"/>',
  upload: '<path d="M12 15V4M7.5 8.5L12 4l4.5 4.5M4.5 19.5h15"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  pause: '<path d="M9 6v12M15 6v12"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  left: '<path d="M14.5 6l-6 6 6 6"/>',
  right: '<path d="M9.5 6l6 6-6 6"/>',
  edit: '<path d="M4 20l1-4.5L16.5 4 20 7.5 8.5 19zM14 6.5l3.5 3.5"/>',
  trash: '<path d="M4.5 7h15M9 7V4h6v3M6.5 7l1 13h9l1-13"/>',
  external: '<path d="M13.5 4.5h6v6M19.5 4.5l-9 9M17 14v5.5H4.5V7H10"/>',
} as const;

export type IconName = keyof typeof PATHS;

export function icon(name: IconName): Html {
  return new Html(
    `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${PATHS[name]}</svg>`,
  );
}

/** The app mark: a ridge line. */
export const LOGO = new Html(
  '<svg class="logo" viewBox="0 0 32 32" aria-hidden="true" focusable="false"><path d="M3 25l9-15 6 9 3.500-5L29 25z" fill="currentColor"/></svg>',
);
