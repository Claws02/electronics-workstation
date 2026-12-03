import { REFERENCE_ARCHITECTURES, type ReferenceArchitecture } from "./architectures";

/**
 * Deterministic keyword matching from a free-text product idea to reference
 * architectures. Explainable by construction: every match lists the words that
 * produced it. (A future AI layer may propose matches, but must show the same
 * kind of evidence.)
 */

export interface ArchitectureMatch {
  architecture: ReferenceArchitecture;
  score: number;
  matchedKeywords: string[];
}

export function normalizeIdea(text: string): string {
  return ` ${text.toLowerCase().replace(/[^a-z0-9+.-]+/g, " ").replace(/\s+/g, " ").trim()} `;
}

/** Multi-word keywords count more, since they are more specific. */
function keywordWeight(keyword: string): number {
  return keyword.includes(" ") ? 2 : 1;
}

export function matchIdea(text: string, architectures: readonly ReferenceArchitecture[] = REFERENCE_ARCHITECTURES): ArchitectureMatch[] {
  const haystack = normalizeIdea(text);
  if (haystack.trim().length === 0) return [];
  return architectures
    .map((architecture) => {
      const matchedKeywords = architecture.keywords.filter((kw) => haystack.includes(` ${normalizeIdea(kw).trim()} `));
      const score = matchedKeywords.reduce((sum, kw) => sum + keywordWeight(kw), 0);
      return { architecture, score, matchedKeywords };
    })
    .filter((m) => m.score > 0)
    .sort((a, b) => b.score - a.score || a.architecture.name.localeCompare(b.architecture.name));
}
