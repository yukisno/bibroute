// src/services/metrics/icoreLoader.ts
import Papa from 'papaparse';

export interface IcoreInfo {
  icoreId: number;
  title: string;
  acronym: string;
  rawRank: string;
  rank: 'A*' | 'A' | 'B' | 'C' | 'National/Regional' | 'Unranked';
  numericScore: number;
  hasDblp: boolean;
  forCodes: string[];
}

// Normalized rank mapping based on icore_schema.json
export function normalizeIcoreRank(rawRank: string): {
  rank: 'A*' | 'A' | 'B' | 'C' | 'National/Regional' | 'Unranked';
  score: number;
} {
  const clean = rawRank.trim();
  
  if (clean === 'A*') {
    return { rank: 'A*', score: 5 };
  }
  if (clean === 'A') {
    return { rank: 'A', score: 4 };
  }
  if (clean === 'B' || clean === 'Australasian B') {
    return { rank: 'B', score: 3 };
  }
  if (clean === 'C' || clean === 'Australasian C') {
    return { rank: 'C', score: 2 };
  }
  
  // National / Regional checks
  if (
    clean.startsWith('National') || 
    clean.startsWith('Regional') ||
    clean === 'National/Regional'
  ) {
    return { rank: 'National/Regional', score: 2 }; // Fixed to 2 per user design decision
  }

  // Fallback / Unranked
  return { rank: 'Unranked', score: 0 };
}

class IcoreRegistry {
  private acronymMap = new Map<string, IcoreInfo>();
  private titleMap = new Map<string, IcoreInfo>();
  private isLoaded = false;

  private cleanString(str: string): string {
    return str
      .toLowerCase()
      .replace(/[^a-z0-9]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  async loadFromUrl(url: string = '/data/CORE.csv'): Promise<void> {
    if (this.isLoaded) return;

    try {
      const response = await fetch(url);
      if (!response.ok) {
        throw new Error(`Failed to fetch ICORE CSV: ${response.status} ${response.statusText}`);
      }
      
      const csvText = await response.text();
      
      return new Promise<void>((resolve, reject) => {
        Papa.parse<string[]>(csvText, {
          header: false, // No header in source CSV
          skipEmptyLines: true,
          complete: (results) => {
            try {
              for (const row of results.data) {
                if (row.length < 5) continue;

                const icoreId = parseInt(row[0].trim(), 10);
                const title = row[1].trim();
                const acronym = row[2].trim();
                const rawRank = row[4].trim();
                const hasDblp = row[5].trim().toLowerCase() === 'yes';
                
                const forCodes: string[] = [];
                if (row[6]) forCodes.push(row[6].trim());
                if (row[7]) forCodes.push(row[7].trim());
                if (row[8]) forCodes.push(row[8].trim());

                const { rank, score } = normalizeIcoreRank(rawRank);

                const info: IcoreInfo = {
                  icoreId,
                  title,
                  acronym,
                  rawRank,
                  rank,
                  numericScore: score,
                  hasDblp,
                  forCodes,
                };

                // Index by uppercase acronym
                this.acronymMap.set(acronym.toUpperCase(), info);
                
                // Index by cleaned title
                this.titleMap.set(this.cleanString(title), info);
              }
              
              this.isLoaded = true;
              resolve();
            } catch (err: unknown) {
              reject(err instanceof Error ? err : new Error(String(err)));
            }
          },
          error: (err: unknown) => reject(err instanceof Error ? err : new Error(String(err))),
        });
      });
    } catch (err: unknown) {
      console.error('Error loading ICORE registry:', err);
      throw err instanceof Error ? err : new Error(String(err));
    }
  }

  /**
   * Matches a conference by venue name (which could contain acronym or title) or specific acronym
   */
  matchConference(venueName: string): IcoreInfo | null {
    if (!venueName) return null;

    // 1. Try matching using exact acronyms found within parenthesis in venueName, e.g. "SIGCOMM '24" or "Conference (KDD)"
    const acronymMatches = venueName.match(/\b([A-Za-z]+)\b/g);
    if (acronymMatches) {
      for (const match of acronymMatches) {
        const info = this.acronymMap.get(match.toUpperCase());
        if (info) return info;
      }
    }

    // 2. Try exact match on cleaned venueName
    const cleanedVenue = this.cleanString(venueName);
    const infoByTitle = this.titleMap.get(cleanedVenue);
    if (infoByTitle) return infoByTitle;

    // 3. Substring matching (fuzzy fallback)
    // Check if any ICORE title is a substring of the venueName or vice-versa
    for (const [titleClean, info] of this.titleMap.entries()) {
      if (titleClean.length > 10 && (cleanedVenue.includes(titleClean) || titleClean.includes(cleanedVenue))) {
        return info;
      }
    }

    return null;
  }
}

export const icoreRegistry = new IcoreRegistry();
