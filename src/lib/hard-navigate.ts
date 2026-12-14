/**
 * Loads `path` as a new document, dropping everything this page holds in
 * memory. In its own file so tests can replace it: jsdom cannot navigate.
 */
export function hardNavigate(path: string): void {
  window.location.replace(path);
}
