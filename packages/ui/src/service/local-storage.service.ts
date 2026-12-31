const isBrowser = () => typeof window !== "undefined";

/** What this browser keeps for the page. A server has no such place: there nothing is kept and nothing is found. */
export const localStorageService = {
  setItem(key: string, value: string): void {
    if (!isBrowser()) return;
    localStorage.setItem(key, value);
  },

  getItem(key: string): string | null {
    if (!isBrowser()) return null;
    return localStorage.getItem(key);
  },

  removeItem(key: string): void {
    if (!isBrowser()) return;
    localStorage.removeItem(key);
  },

  clear(): void {
    if (!isBrowser()) return;
    localStorage.clear();
  },

  setObject(key: string, value: unknown): void {
    if (!isBrowser()) return;
    this.setItem(key, JSON.stringify(value));
  },

  getObject<T>(key: string): T | null {
    const item = this.getItem(key);
    if (!item) return null;
    return JSON.parse(item) as T;
  },
};
