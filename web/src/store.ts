// What stays on this phone. With the storage blocked or full, the page works
// the same and only forgets.

export function stored(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function keep(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Nothing to tell the reader: the choice holds until the page is closed.
  }
}
