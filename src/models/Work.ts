import { AuthorShip } from './Author';

export interface LlmAnalysisResult {
  domain: string;
  task: string;
  method: string;
  paperType?: 'Survey' | 'Original' | 'Unknown';
  reasoning: string;
}

export interface Work {
  // Identity
  id: string;                    // OpenAlex ID (e.g., "W2741809807")
  doi?: string;                  // DOI (cleaned, e.g. "10.1145/3318464.3389700")
  bibtexKey?: string;            // BibTeX citation key from user input (e.g. "smith2020design")

  // Metadata
  title: string;
  publicationYear: number;
  abstract?: string;
  type: string;                  // "journal-article", "proceedings-article", "book", etc.

  // Source (Venue)
  sourceId?: string;             // OpenAlex Source ID
  sourceName?: string;           // Journal/Conference name

  // Authors
  authors: AuthorShip[];

  // Citation data
  citedByCount: number;
  referencedWorksIds: string[];  // IDs of works this paper references (out-citations)
  citedByIds?: string[];         // IDs of works that reference this paper (in-citations)

  // Subject/Keywords (useful for clustering/labeling)
  concepts?: {
    id: string;
    displayName: string;
    level: number;
    score: number;
  }[];
  keywords?: string[];
  llmClusterLabel?: string;
  llmAnalysis?: LlmAnalysisResult;

  // Collection metadata
  collectionDepth: number;       // 0 = seed (user input), 1 = 1st gen, etc.
  isSeed: boolean;               // Whether this was part of the original user input seed

  // User modifications
  userModifiedTitle?: string;
  userModifiedAuthors?: string;

  // Timestamps
  fetchedAt: number;             // Unix timestamp
}
