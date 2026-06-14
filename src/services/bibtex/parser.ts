// src/services/bibtex/parser.ts
import * as bibtexParse from 'bibtex-parse-js';
import { Work } from '../../models/Work';
import { AuthorShip } from '../../models/Author';

// Helper to clean braces/quotes from BibTeX field values
function cleanValue(val?: string): string {
  if (!val) return '';
  return val
    .trim()
    .replace(/^\{/, '')   // Remove outermost opening brace
    .replace(/\}$/, '')   // Remove outermost closing brace
    .replace(/^"/, '')    // Remove outermost opening quote
    .replace(/"$/, '')    // Remove outermost closing quote
    .replace(/[{}]/g, '') // Remove ALL remaining inner braces (e.g. {Deep Learning} → Deep Learning)
    .replace(/\\(.)/g, '$1') // Clean escaped characters (e.g. \& → &)
    .replace(/\s+/g, ' ')   // Normalize whitespace
    .trim();
}

/**
 * Normalize a BibTeX string for search queries.
 * Removes all braces, LaTeX commands, and normalizes whitespace.
 */
export function normalizeBibtexString(val: string): string {
  return cleanValue(val);
}

// Simple author parser (e.g. "Smith, John and Doe, Jane" or "John Smith and Jane Doe")
export function parseBibtexAuthors(authorString?: string): AuthorShip[] {
  if (!authorString) return [];
  
  const rawAuthors = cleanValue(authorString).split(/\s+and\s+/i);
  
  return rawAuthors.map((rawAuthor, idx) => {
    let displayName = rawAuthor.trim();
    
    // Convert "Last, First" format to "First Last"
    if (displayName.includes(',')) {
      const parts = displayName.split(',').map(p => p.trim());
      if (parts.length === 2) {
        displayName = `${parts[1]} ${parts[0]}`;
      }
    }

    const cleanId = `temp_author_${idx}_${displayName.toLowerCase().replace(/[^a-z0-9]/g, '')}`;

    return {
      author: {
        id: cleanId,
        displayName,
      },
      authorPosition: idx === 0 ? 'first' : (idx === rawAuthors.length - 1 ? 'last' : 'middle'),
      institutions: [],
    };
  });
}

// Clean DOI string to get pure path: e.g. "https://doi.org/10.1145/3318464.3389700" -> "10.1145/3318464.3389700"
export function cleanDoi(doi?: string): string | undefined {
  if (!doi) return undefined;
  const cleaned = cleanValue(doi);
  const match = cleaned.match(/(10\.\d{4,9}\/[-._;()/:A-Z0-9]+)/i);
  return match ? match[1] : cleaned;
}

export interface ParsedBibtexResult {
  works: Work[];
  errors: string[];
}

/**
 * Parse BibTeX string into partial Work models
 */
export function parseBibtex(bibtexText: string): ParsedBibtexResult {
  const errors: string[] = [];
  const works: Work[] = [];

  try {
    const entries = bibtexParse.toJSON(bibtexText);
    
    for (const entry of entries) {
      try {
        const tags = entry.entryTags;
        const title = cleanValue(tags.title);
        
        if (!title) {
          errors.push(`Entry '${entry.citationKey || 'unknown'}' has no title.`);
          continue;
        }

        const publicationYear = tags.year ? parseInt(cleanValue(tags.year), 10) : new Date().getFullYear();
        const doi = cleanDoi(tags.doi);
        const sourceName = cleanValue(tags.journal || tags.booktitle || tags.publisher || '');
        const bibtexKey = entry.citationKey || `key_${title.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 10)}`;

        // Generate a temporary ID that can be resolved later with OpenAlex
        // A temporary ID is marked by the 'temp_' prefix
        const id = doi ? `temp_doi_${doi}` : `temp_key_${bibtexKey}`;

        const work: Work = {
          id,
          doi,
          bibtexKey,
          title,
          publicationYear,
          type: entry.entryType.toLowerCase(),
          sourceName: sourceName || undefined,
          authors: parseBibtexAuthors(tags.author),
          citedByCount: 0,
          referencedWorksIds: [],
          collectionDepth: 0,
          isSeed: true,
          fetchedAt: Date.now(),
        };

        works.push(work);
      } catch (err: unknown) {
        const errorMsg = err instanceof Error ? err.message : String(err);
        errors.push(`Error parsing entry '${entry.citationKey || 'unknown'}': ${errorMsg}`);
      }
    }
  } catch (err: unknown) {
    const errorMsg = err instanceof Error ? err.message : String(err);
    errors.push(`Global parsing error: ${errorMsg}`);
  }

  return { works, errors };
}
