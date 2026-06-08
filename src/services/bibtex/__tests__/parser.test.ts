// src/services/bibtex/__tests__/parser.test.ts
import { describe, it, expect } from 'vitest';
import { parseBibtex, cleanDoi, parseBibtexAuthors, normalizeBibtexString } from '../parser';

describe('BibTeX Parser Unit Tests', () => {
  describe('cleanDoi', () => {
    it('should extract pure DOI path from full URL', () => {
      expect(cleanDoi('https://doi.org/10.1145/3318464.3389700')).toBe('10.1145/3318464.3389700');
      expect(cleanDoi('10.1145/3318464.3389700')).toBe('10.1145/3318464.3389700');
    });

    it('should return undefined for empty input', () => {
      expect(cleanDoi(undefined)).toBeUndefined();
      expect(cleanDoi('')).toBeUndefined();
    });
  });

  describe('normalizeBibtexString', () => {
    it('should remove all nested braces from BibTeX titles', () => {
      expect(normalizeBibtexString('{A Survey on {Deep Learning} for {NLP}}')).toBe('A Survey on Deep Learning for NLP');
    });

    it('should handle double-braced titles', () => {
      expect(normalizeBibtexString('{{Attention Is All You Need}}')).toBe('Attention Is All You Need');
    });

    it('should handle titles with no braces', () => {
      expect(normalizeBibtexString('Simple Title')).toBe('Simple Title');
    });

    it('should normalize extra whitespace', () => {
      expect(normalizeBibtexString('{A   Title  with   Spaces}')).toBe('A Title with Spaces');
    });

    it('should handle LaTeX escape characters', () => {
      expect(normalizeBibtexString('{Caf\\é and \\& More}')).toBe('Café and & More');
    });
  });

  describe('parseBibtexAuthors', () => {
    it('should parse and format single author in standard layout', () => {
      const result = parseBibtexAuthors('John Smith');
      expect(result).toHaveLength(1);
      expect(result[0].author.displayName).toBe('John Smith');
      expect(result[0].authorPosition).toBe('first');
    });

    it('should convert Last, First format to First Last', () => {
      const result = parseBibtexAuthors('Smith, John');
      expect(result).toHaveLength(1);
      expect(result[0].author.displayName).toBe('John Smith');
    });

    it('should parse multiple authors with correct roles', () => {
      const result = parseBibtexAuthors('Smith, John and Doe, Jane and Lee, Bruce');
      expect(result).toHaveLength(3);
      expect(result[0].author.displayName).toBe('John Smith');
      expect(result[0].authorPosition).toBe('first');
      expect(result[1].author.displayName).toBe('Jane Doe');
      expect(result[1].authorPosition).toBe('middle');
      expect(result[2].author.displayName).toBe('Bruce Lee');
      expect(result[2].authorPosition).toBe('last');
    });
  });

  describe('parseBibtex', () => {
    it('should parse valid BibTeX entry to Work structure', () => {
      const bibtex = `@article{test2024,
        title = {Designing Citation Networks},
        author = {Smith, John and Doe, Jane},
        journal = {Journal of Testing},
        year = {2024},
        doi = {10.1000/xyz123}
      }`;

      const { works, errors } = parseBibtex(bibtex);
      expect(errors).toHaveLength(0);
      expect(works).toHaveLength(1);
      
      const work = works[0];
      expect(work.title).toBe('Designing Citation Networks');
      expect(work.publicationYear).toBe(2024);
      expect(work.doi).toBe('10.1000/xyz123');
      expect(work.sourceName).toBe('Journal of Testing');
      expect(work.isSeed).toBe(true);
      expect(work.collectionDepth).toBe(0);
      expect(work.id).toBe('temp_doi_10.1000/xyz123');
    });

    it('should strip nested braces from BibTeX title', () => {
      const bibtex = `@inproceedings{vaswani2017,
        title = {{Attention Is All You Need}},
        author = {Vaswani, Ashish},
        year = {2017}
      }`;

      const { works, errors } = parseBibtex(bibtex);
      expect(errors).toHaveLength(0);
      expect(works).toHaveLength(1);
      expect(works[0].title).toBe('Attention Is All You Need');
    });

    it('should strip inner braces used for case protection', () => {
      const bibtex = `@article{test2024,
        title = {A Survey on {Deep Learning} for {Natural Language Processing}},
        author = {Smith, John},
        year = {2024}
      }`;

      const { works } = parseBibtex(bibtex);
      expect(works).toHaveLength(1);
      expect(works[0].title).toBe('A Survey on Deep Learning for Natural Language Processing');
    });

    it('should generate warning for missing title', () => {
      const bibtex = `@article{test2024,
        author = {Smith, John},
        year = {2024}
      }`;

      const { works, errors } = parseBibtex(bibtex);
      expect(works).toHaveLength(0);
      expect(errors).toHaveLength(1);
      expect(errors[0]).toContain('no title');
    });
  });
});

