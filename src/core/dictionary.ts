/** Word lookup over a sorted array: far lighter on phone memory than a trie. */
export class Dictionary {
  private readonly words: string[];

  constructor(words: string[]) {
    this.words = [...words].sort();
  }

  private firstAtOrAfter(text: string): string | undefined {
    let lo = 0;
    let hi = this.words.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (this.words[mid] < text) lo = mid + 1;
      else hi = mid;
    }
    return this.words[lo];
  }

  has(word: string): boolean {
    return this.firstAtOrAfter(word) === word;
  }

  hasPrefix(prefix: string): boolean {
    return this.firstAtOrAfter(prefix)?.startsWith(prefix) ?? false;
  }
}
