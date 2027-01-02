/** Opens an address outside the web app. It is a function of its own so that tests can replace it. */
export function leaveTo(url: string): void {
  window.location.assign(url);
}
