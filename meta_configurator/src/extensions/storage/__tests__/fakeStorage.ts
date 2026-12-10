
// In-memory implementation of the browser Storage interface for tests.
// Optionally throws on writes, to simulate a full or blocked storage.

export class FakeStorage implements Storage {
  private readonly items = new Map<string, string>();

  constructor(private readonly failOnWrite = false) {}

  get length(): number {
    return this.items.size;
  }

  clear(): void {
    this.items.clear();
  }

  getItem(key: string): string | null {
    return this.items.has(key) ? this.items.get(key)! : null;
  }

  key(index: number): string | null {
    return Array.from(this.items.keys())[index] ?? null;
  }

  removeItem(key: string): void {
    this.items.delete(key);
  }

  setItem(key: string, value: string): void {
    if (this.failOnWrite) {
      throw new DOMException('The quota has been exceeded.', 'QuotaExceededError');
    }
    this.items.set(key, String(value));
  }
}
