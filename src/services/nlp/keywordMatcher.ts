// src/services/nlp/keywordMatcher.ts

/**
 * Searches the text for any of the keywords defined in the dictionary.
 * If a keyword is found, returns its corresponding standard term.
 * 
 * @param text The text to search within (e.g., title + abstract)
 * @param dictionary A mapping from Standard Term -> Array of keywords/synonyms
 * @returns The matched standard term, or null if no match is found.
 */
export function matchGlossaryField(text: string, dictionary?: Record<string, string[]>): string | null {
  if (!dictionary) return null;

  for (const [standardTerm, keywords] of Object.entries(dictionary)) {
    if (!keywords || !Array.isArray(keywords)) continue;

    for (const keyword of keywords) {
      const kw = keyword.trim();
      if (!kw) continue;
      
      // Escape regex special chars
      const escaped = kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      
      // If keyword consists entirely of ASCII letters/numbers, use word boundaries
      // to prevent partial matches (e.g. "CV" matching "CSV" or "macv").
      // If it contains CJK characters or symbols, don't use word boundaries.
      const isAsciiWord = /^[A-Za-z0-9_]+$/.test(kw);
      const pattern = isAsciiWord ? `\\b${escaped}\\b` : escaped;
      
      const regex = new RegExp(pattern, 'i');
      if (regex.test(text)) {
        return standardTerm;
      }
    }
  }
  
  return null;
}
