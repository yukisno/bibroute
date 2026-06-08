// src/services/openalex/types.ts

export interface OpenAlexWorkResponse {
  id: string;
  doi?: string;
  title: string;
  publication_year: number;
  type: string;
  abstract_inverted_index?: { [key: string]: number[] };
  
  primary_location?: {
    source?: {
      id: string;
      display_name: string;
      type: string;
      issn?: string[];
      issn_l?: string;
    } | null;
  } | null;

  authorships: {
    author: {
      id: string;
      display_name: string;
      orcid?: string;
    };
    author_position: 'first' | 'middle' | 'last' | 'any';
    institutions: {
      id: string;
      display_name: string;
      country_code?: string;
    }[];
  }[];

  cited_by_count: number;
  referenced_works: string[]; // List of OpenAlex Work IDs

  x_concepts?: {
    id: string;
    display_name: string;
    level: number;
    score: number;
  }[];
  
  keywords?: {
    id: string;
    display_name: string;
    score: number;
  }[];
}

export interface OpenAlexSourceResponse {
  id: string;
  display_name: string;
  type: string;
  issn?: string[];
  issn_l?: string;
  works_count: number;
  cited_by_count: number;
  summary_stats?: {
    h_index?: number;
    '2yr_mean_citedness'?: number;
  };
}

export interface OpenAlexApiResponse<T> {
  meta: {
    count: number;
    db_response_time_ms: number;
    page: number;
    per_page: number;
  };
  results: T[];
}
