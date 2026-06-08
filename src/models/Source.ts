// src/models/Source.ts

export interface Source {
  id: string;                    // OpenAlex Source ID (e.g., "S137773030")
  displayName: string;
  type: string;                  // "journal", "conference", "book_series", "repository", "other"
  issn?: string[];

  // Metrics (from OpenAlex)
  worksCount: number;
  citedByCount: number;
  twoYearMeanCitedness?: number; // ≈ Impact Factor (2-year mean citedness)
  hIndex?: number;

  // Static ranking (from ICORE CSV)
  icoreRank?: 'A*' | 'A' | 'B' | 'C' | 'National/Regional' | 'Unranked';
  icoreNumericScore?: number;    // A*=5, A=4, B=3, C=2, National/Regional=2, Unranked=0

  // SJR/Metrics if available
  sjr?: number;                  // SCImago Journal Rank indicator
  sjrBestQuartile?: string;      // e.g. "Q1", "Q2", etc.

  fetchedAt: number;
}
