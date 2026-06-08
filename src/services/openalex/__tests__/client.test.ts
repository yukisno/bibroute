// src/services/openalex/__tests__/client.test.ts
import { describe, it, expect } from 'vitest';
import { reconstructAbstract, mapWorkResponseToWork, mapSourceResponseToSource } from '../client';
import { OpenAlexWorkResponse, OpenAlexSourceResponse } from '../types';

describe('OpenAlex Client Mapping Unit Tests', () => {
  describe('reconstructAbstract', () => {
    it('should reconstruct original abstract string from inverted index', () => {
      const index = {
        'This': [0],
        'is': [1],
        'a': [2],
        'test': [3],
        'abstract.': [4],
      };
      const result = reconstructAbstract(index);
      expect(result).toBe('This is a test abstract.');
    });

    it('should return empty string for empty index', () => {
      expect(reconstructAbstract(undefined)).toBe('');
      expect(reconstructAbstract({})).toBe('');
    });
  });

  describe('mapWorkResponseToWork', () => {
    it('should correctly map API response to Work model', () => {
      const mockWork: OpenAlexWorkResponse = {
        id: 'https://openalex.org/W123456789',
        doi: 'https://doi.org/10.1145/3318464.3389700',
        title: 'Mock Paper Title',
        publication_year: 2020,
        type: 'journal-article',
        abstract_inverted_index: {
          'Mock': [0],
          'abstract': [1]
        },
        primary_location: {
          source: {
            id: 'https://openalex.org/S137773030',
            display_name: 'Mock Journal',
            type: 'journal',
            issn: ['1234-5678'],
            issn_l: '1234-5678',
          }
        },
        authorships: [
          {
            author: {
              id: 'https://openalex.org/A500000001',
              display_name: 'John Doe',
              orcid: 'https://orcid.org/0000-0002-1825-0097'
            },
            author_position: 'first',
            institutions: [
              {
                id: 'https://openalex.org/I136199984',
                display_name: 'Mock University',
                country_code: 'US'
              }
            ]
          }
        ],
        cited_by_count: 42,
        referenced_works: ['https://openalex.org/W987654321'],
        x_concepts: [
          {
            id: 'https://openalex.org/C123',
            display_name: 'Computer Science',
            level: 0,
            score: 0.95
          }
        ],
        keywords: [
          {
            id: 'https://openalex.org/K456',
            display_name: 'caching',
            score: 0.88
          }
        ]
      };

      const work = mapWorkResponseToWork(mockWork, true, 0);

      expect(work.id).toBe('W123456789');
      expect(work.doi).toBe('10.1145/3318464.3389700');
      expect(work.title).toBe('Mock Paper Title');
      expect(work.publicationYear).toBe(2020);
      expect(work.abstract).toBe('Mock abstract');
      expect(work.type).toBe('journal-article');
      expect(work.sourceId).toBe('S137773030');
      expect(work.sourceName).toBe('Mock Journal');
      expect(work.citedByCount).toBe(42);
      expect(work.referencedWorksIds).toEqual(['W987654321']);
      expect(work.isSeed).toBe(true);
      expect(work.collectionDepth).toBe(0);
      expect(work.keywords).toEqual(['caching']);

      expect(work.authors).toHaveLength(1);
      expect(work.authors[0].author.id).toBe('A500000001');
      expect(work.authors[0].author.displayName).toBe('John Doe');
      expect(work.authors[0].author.orcid).toBe('0000-0002-1825-0097');
      expect(work.authors[0].institutions[0].id).toBe('I136199984');
      expect(work.authors[0].institutions[0].countryCode).toBe('US');
    });
  });

  describe('mapSourceResponseToSource', () => {
    it('should map API response to Source model', () => {
      const mockSource: OpenAlexSourceResponse = {
        id: 'https://openalex.org/S137773030',
        display_name: 'Mock Venue Name',
        type: 'journal',
        issn: ['1234-5678'],
        issn_l: '1234-5678',
        works_count: 500,
        cited_by_count: 10000,
        summary_stats: {
          h_index: 85,
          '2yr_mean_citedness': 4.25
        }
      };

      const source = mapSourceResponseToSource(mockSource);

      expect(source.id).toBe('S137773030');
      expect(source.displayName).toBe('Mock Venue Name');
      expect(source.type).toBe('journal');
      expect(source.issn).toEqual(['1234-5678']);
      expect(source.worksCount).toBe(500);
      expect(source.citedByCount).toBe(10000);
      expect(source.hIndex).toBe(85);
      expect(source.twoYearMeanCitedness).toBe(4.25);
    });
  });
});
