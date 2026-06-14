/* eslint-disable @typescript-eslint/no-explicit-any */
// src/services/openalex/client.ts
import { db } from '../../db/db';
import { Work } from '../../models/Work';
import { Source } from '../../models/Source';
import { OpenAlexWorkResponse, OpenAlexSourceResponse, OpenAlexApiResponse } from './types';

// Helper to reconstruct abstract from inverted index
export function reconstructAbstract(invertedIndex?: { [key: string]: number[] }): string {
  if (!invertedIndex) return '';
  const words: string[] = [];
  for (const [word, positions] of Object.entries(invertedIndex)) {
    for (const pos of positions) {
      words[pos] = word;
    }
  }
  return words.filter(w => w !== undefined).join(' ').trim();
}

// Map OpenAlex Work response to Bibroute Work model
export function mapWorkResponseToWork(
  resp: OpenAlexWorkResponse,
  isSeed: boolean = false,
  collectionDepth: number = 0
): Work {
  const source = resp.primary_location?.source;
  const keywords = resp.keywords?.map(k => k.display_name) || [];
  
  return {
    id: resp.id ? resp.id.replace('https://openalex.org/', '') : '', // Clean ID, e.g., W123456
    doi: resp.doi ? resp.doi.replace('https://doi.org/', '') : undefined,
    title: resp.title,
    publicationYear: resp.publication_year,
    abstract: reconstructAbstract(resp.abstract_inverted_index),
    type: resp.type,
    sourceId: source?.id ? source.id.replace('https://openalex.org/', '') : undefined,
    sourceName: source?.display_name || undefined,
    authors: (resp.authorships || []).map(a => ({
      author: {
        id: a.author?.id ? a.author.id.replace('https://openalex.org/', '') : '',
        displayName: a.author?.display_name || '',
        orcid: a.author?.orcid ? a.author.orcid.replace('https://orcid.org/', '') : undefined,
      },
      authorPosition: a.author_position,
      institutions: (a.institutions || []).map(i => ({
        id: i.id ? i.id.replace('https://openalex.org/', '') : '',
        displayName: i.display_name,
        countryCode: i.country_code,
      })),
    })),
    citedByCount: resp.cited_by_count || 0,
    referencedWorksIds: (resp.referenced_works || []).filter(Boolean).map(id => id.replace('https://openalex.org/', '')),
    collectionDepth,
    isSeed,
    concepts: (resp.x_concepts || []).map(c => ({
      id: c.id ? c.id.replace('https://openalex.org/', '') : '',
      displayName: c.display_name,
      level: c.level,
      score: c.score,
    })),
    keywords,
    fetchedAt: Date.now(),
  };
}

// Map OpenAlex Source response to Bibroute Source model
export function mapSourceResponseToSource(resp: OpenAlexSourceResponse): Source {
  return {
    id: resp.id ? resp.id.replace('https://openalex.org/', '') : '',
    displayName: resp.display_name,
    type: resp.type,
    issn: resp.issn,
    worksCount: resp.works_count,
    citedByCount: resp.cited_by_count,
    twoYearMeanCitedness: resp.summary_stats?.['2yr_mean_citedness'] || 0,
    hIndex: resp.summary_stats?.h_index || 0,
    fetchedAt: Date.now(),
  };
}

// String similarity using word-level Jaccard on bigrams
// Used to verify OpenAlex search results match the intended BibTeX title
export function titleSimilarity(a: string, b: string): number {
  const normalize = (s: string) => s.toLowerCase().replace(/[^a-z0-9\s]/g, '').replace(/\s+/g, ' ').trim();
  const bigrams = (s: string) => {
    const words = s.split(' ');
    const result = new Set<string>();
    for (let i = 0; i < words.length - 1; i++) {
      result.add(`${words[i]} ${words[i + 1]}`);
    }
    // Also add single words for short titles
    for (const w of words) {
      result.add(w);
    }
    return result;
  };

  const na = normalize(a);
  const nb = normalize(b);
  if (na === nb) return 1.0;
  if (!na || !nb) return 0.0;

  const setA = bigrams(na);
  const setB = bigrams(nb);
  let intersection = 0;
  for (const item of setA) {
    if (setB.has(item)) intersection++;
  }
  const union = setA.size + setB.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

// Request Queue for rate-limiting client-side calls
class RateLimiter {
  private queue: (() => Promise<any>)[] = [];
  private activeCount = 0;
  private maxConcurrent = 3;  // Safe concurrency limit
  private delayBetweenRequests = 200; // Spacing in milliseconds (5 requests per second)
  private lastRequestTime = 0;

  async enqueue<T>(requestFn: () => Promise<T>): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      this.queue.push(async () => {
        try {
          const res = await requestFn();
          resolve(res);
        } catch (err) {
          reject(err);
        }
      });
      this.processQueue();
    });
  }

  private async processQueue() {
    if (this.activeCount >= this.maxConcurrent || this.queue.length === 0) return;

    const nextFn = this.queue.shift();
    if (!nextFn) return;

    this.activeCount++;
    
    // Ensure minimal spacing between requests
    const now = Date.now();
    const timeSinceLast = now - this.lastRequestTime;
    if (timeSinceLast < this.delayBetweenRequests) {
      await new Promise(r => setTimeout(r, this.delayBetweenRequests - timeSinceLast));
    }
    this.lastRequestTime = Date.now();

    try {
      await nextFn();
    } finally {
      this.activeCount--;
      this.processQueue();
    }
  }
}

const limiter = new RateLimiter();

export class OpenAlexClient {
  private explicitEmail: string | null = null;
  private explicitApiKey: string | null = null;

  setCredentials(email: string | null, apiKey: string | null) {
    this.explicitEmail = email;
    this.explicitApiKey = apiKey;
  }

  private getEmail(): string | null {
    if (this.explicitEmail) return this.explicitEmail;
    if (typeof localStorage !== 'undefined') {
      return localStorage.getItem('openalex_email');
    }
    return null;
  }

  private getApiKey(): string | null {
    if (this.explicitApiKey) return this.explicitApiKey;
    if (typeof localStorage !== 'undefined') {
      return localStorage.getItem('openalex_api_key');
    }
    return null;
  }

  private buildUrl(endpoint: string, params: Record<string, string>): string {
    const url = new URL(`https://api.openalex.org/${endpoint}`);
    
    // Add parameters
    Object.entries(params).forEach(([key, val]) => {
      url.searchParams.append(key, val);
    });

    // Add Polite Pool email
    const email = this.getEmail();
    if (email) {
      url.searchParams.append('mailto', email);
    }

    // Add API key if present
    const apiKey = this.getApiKey();
    if (apiKey) {
      url.searchParams.append('api_key', apiKey);
    }

    return url.toString();
  }

  private async fetchWithLimit<T>(url: string): Promise<T> {
    return limiter.enqueue(async () => {
      const response = await fetch(url, {
        headers: {
          'Accept': 'application/json',
        }
      });

      if (!response.ok) {
        throw new Error(`OpenAlex API error: ${response.status} ${response.statusText}`);
      }

      return response.json() as Promise<T>;
    });
  }

  /**
   * Fetch a single work by DOI
   */
  async fetchWorkByDoi(doi: string): Promise<OpenAlexWorkResponse> {
    const cleanDoi = doi.trim().replace(/^https?:\/\/doi\.org\//, '');
    const url = this.buildUrl(`works/doi:${cleanDoi}`, {});
    return this.fetchWithLimit<OpenAlexWorkResponse>(url);
  }

  /**
   * Search for a work by title and optional year (fallback when no DOI is available).
   * Returns the best matching work, or null if no sufficiently similar result is found.
   */
  async searchWorkByTitle(title: string, year?: number): Promise<OpenAlexWorkResponse | null> {
    // Normalize: remove braces, extra spaces
    const normalizedTitle = title
      .replace(/[{}]/g, '')
      .replace(/\s+/g, ' ')
      .trim();

    if (!normalizedTitle) return null;

    const params: Record<string, string> = {
      search: normalizedTitle,
      per_page: '5',
    };
    if (year) {
      params.filter = `publication_year:${year}`;
    }

    const url = this.buildUrl('works', params);
    const resp = await this.fetchWithLimit<OpenAlexApiResponse<OpenAlexWorkResponse>>(url);

    if (resp.results.length === 0) return null;

    // Pick the result with highest title similarity
    const normalizedLower = normalizedTitle.toLowerCase();
    let bestWork = resp.results[0];
    let bestSim = 0;

    for (const work of resp.results) {
      const sim = titleSimilarity(work.title || '', normalizedLower);
      if (sim > bestSim) {
        bestSim = sim;
        bestWork = work;
      }
    }

    // Require minimum similarity of 0.6 to accept
    if (bestSim < 0.6) return null;

    return bestWork;
  }

  /**
   * Fetch works by OpenAlex IDs (batched up to 50)
   */
  async fetchWorksByIds(ids: string[]): Promise<OpenAlexWorkResponse[]> {
    if (ids.length === 0) return [];
    
    const cleanedIds = ids.filter(Boolean).map(id => id.replace('https://openalex.org/', ''));
    const results: OpenAlexWorkResponse[] = [];
    
    // OpenAlex allows a maximum url length, so we batch by 50 IDs at a time
    const batchSize = 50;
    for (let i = 0; i < cleanedIds.length; i += batchSize) {
      const batch = cleanedIds.slice(i, i + batchSize);
      const filter = `openalex_id:${batch.map(id => `https://openalex.org/${id}`).join('|')}`;
      const url = this.buildUrl('works', { filter, per_page: batch.length.toString() });
      const resp = await this.fetchWithLimit<OpenAlexApiResponse<OpenAlexWorkResponse>>(url);
      results.push(...resp.results);
    }
    
    return results;
  }

  /**
   * Fetch works that cite any of the given OpenAlex IDs (Forward Citations).
   * It sorts the results by cited_by_count descending to get the most important ones.
   */
  async fetchCitingWorks(ids: string[], limit: number = 50): Promise<OpenAlexWorkResponse[]> {
    if (ids.length === 0) return [];
    
    const cleanedIds = ids.filter(Boolean).map(id => id.replace('https://openalex.org/', ''));
    const results: OpenAlexWorkResponse[] = [];
    
    // We batch by 50 IDs to avoid URL length limits
    const batchSize = 50;
    for (let i = 0; i < cleanedIds.length; i += batchSize) {
      const batch = cleanedIds.slice(i, i + batchSize);
      // "cites:W123|W456" finds works that cite W123 OR W456
      const filter = `cites:${batch.map(id => `https://openalex.org/${id}`).join('|')}`;
      
      const params: Record<string, string> = {
        filter,
        sort: 'cited_by_count:desc', // Prioritize highly cited papers to avoid citation explosion
        per_page: Math.min(limit, 200).toString(), // OpenAlex allows max 200 per page
      };
      
      const url = this.buildUrl('works', params);
      const resp = await this.fetchWithLimit<OpenAlexApiResponse<OpenAlexWorkResponse>>(url);
      
      results.push(...resp.results);
      
      // If we already hit the limit, we can stop or truncate.
      // Note: Since we are batching, limit applies per batch. To be safe, we just let it fetch
      // the limit per batch and we will trim the overall result.
    }
    
    // Sort all results globally by cited_by_count and slice to the absolute limit.
    results.sort((a, b) => (b.cited_by_count || 0) - (a.cited_by_count || 0));
    return results.slice(0, limit);
  }


  /**
   * Fetch a single source by ID (from Cache first, then API)
   */
  async fetchSource(id: string): Promise<Source> {
    const cleanId = id.replace('https://openalex.org/', '');
    
    // Check IndexedDB cache first
    const cached = await db.sources.get(cleanId);
    // Cache valid for 30 days
    if (cached && Date.now() - cached.fetchedAt < 30 * 24 * 60 * 60 * 1000) {
      return cached;
    }

    const url = this.buildUrl(`sources/${cleanId}`, {});
    const resp = await this.fetchWithLimit<OpenAlexSourceResponse>(url);
    const source = mapSourceResponseToSource(resp);
    
    // Cache to DB
    await db.sources.put(source);
    return source;
  }

  /**
   * Fetch multiple sources in batch
   */
  async fetchSourcesByIds(ids: string[]): Promise<Source[]> {
    if (ids.length === 0) return [];
    
    const cleanedIds = ids.filter(Boolean).map(id => id.replace('https://openalex.org/', ''));
    const results: Source[] = [];
    const missingIds: string[] = [];

    // Check DB first
    for (const id of cleanedIds) {
      const cached = await db.sources.get(id);
      if (cached && Date.now() - cached.fetchedAt < 30 * 24 * 60 * 60 * 1000) {
        results.push(cached);
      } else {
        missingIds.push(id);
      }
    }

    if (missingIds.length > 0) {
      const batchSize = 50;
      for (let i = 0; i < missingIds.length; i += batchSize) {
        const batch = missingIds.slice(i, i + batchSize);
        const filter = `openalex_id:${batch.map(id => `https://openalex.org/${id}`).join('|')}`;
        const url = this.buildUrl('sources', { filter, per_page: batch.length.toString() });
        const resp = await this.fetchWithLimit<OpenAlexApiResponse<OpenAlexSourceResponse>>(url);
        
        const mappedSources = resp.results.map(mapSourceResponseToSource);
        for (const source of mappedSources) {
          await db.sources.put(source);
          results.push(source);
        }
      }
    }

    return results;
  }
}

export const openAlexClient = new OpenAlexClient();

