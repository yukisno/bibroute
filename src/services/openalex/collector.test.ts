/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { db } from '../../db/db';
import 'fake-indexeddb/auto';
import { runCollection } from './collector';
import { openAlexClient } from './client';
import { Work } from '../../models/Work';

// Mock the openAlexClient
vi.mock('./client', async () => {
  const actual = await vi.importActual('./client') as any;
  return {
    ...actual,
    openAlexClient: {
      setCredentials: vi.fn(),
      fetchWorksByIds: vi.fn(),
      fetchWorkByDoi: vi.fn(),
      searchWorkByTitle: vi.fn(),
    },
  };
});

describe('Recursive Citation Collector', () => {
  const projectId = 'proj-test';

  beforeEach(async () => {
    // Clear DB
    await db.works.clear();
    await db.edges.clear();
    await db.projects.clear();
    
    await db.projects.put({
      id: projectId,
      name: 'Test Project',
      createdAt: Date.now(),
      updatedAt: Date.now(),
    });
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  // ─── Phase 0: Seed Resolution Tests ───

  it('should resolve temp_doi_ seeds via DOI lookup before recursive collection', async () => {
    // Seed with a temporary DOI-based ID (as created by BibTeX parser)
    const seedWork: Work & { projectId: string } = {
      id: 'temp_doi_10.1234/test',
      projectId,
      doi: '10.1234/test',
      title: 'A Test Paper',
      publicationYear: 2020,
      type: 'journal-article',
      authors: [],
      citedByCount: 0,
      referencedWorksIds: [], // Empty — BibTeX doesn't have this
      collectionDepth: 0,
      isSeed: true,
      bibtexKey: 'test2020',
      fetchedAt: Date.now(),
    };
    await db.works.put(seedWork);

    // Mock DOI lookup returns full OpenAlex record with references
    (openAlexClient.fetchWorkByDoi as any).mockResolvedValueOnce({
      id: 'https://openalex.org/W111',
      doi: 'https://doi.org/10.1234/test',
      title: 'A Test Paper',
      publication_year: 2020,
      type: 'journal-article',
      authorships: [],
      cited_by_count: 10,
      referenced_works: ['https://openalex.org/W222', 'https://openalex.org/W333'],
    });

    // Mock for depth 1 collection
    (openAlexClient.fetchWorksByIds as any).mockResolvedValueOnce([
      {
        id: 'https://openalex.org/W222',
        title: 'Ref Paper 2',
        publication_year: 2019,
        type: 'journal-article',
        authorships: [],
        cited_by_count: 5,
        referenced_works: [],
      },
      {
        id: 'https://openalex.org/W333',
        title: 'Ref Paper 3',
        publication_year: 2018,
        type: 'journal-article',
        authorships: [],
        cited_by_count: 50,
        referenced_works: [],
      },
    ]);

    const onProgress = vi.fn();
    await runCollection({
      projectId,
      maxDepth: 1,
      maxWidth: 10,
      email: 'test@example.com',
      apiKey: null,
    }, onProgress);

    // The temp seed should be replaced with the resolved OpenAlex work
    const works = await db.works.toArray();
    expect(works.length).toBe(3); // W111, W222, W333
    
    // Verify the temp ID is gone
    const tempWorks = works.filter(w => w.id.startsWith('temp_'));
    expect(tempWorks.length).toBe(0);

    // Verify the resolved seed has the correct data
    const resolvedSeed = works.find(w => w.id === 'W111');
    expect(resolvedSeed).toBeDefined();
    expect(resolvedSeed!.isSeed).toBe(true);
    expect(resolvedSeed!.bibtexKey).toBe('test2020'); // Preserved from original
    expect(resolvedSeed!.referencedWorksIds).toEqual(['W222', 'W333']);

    // Verify edges were created
    const edges = await db.edges.toArray();
    expect(edges.length).toBe(2);

    // Verify summary
    const completedCall = onProgress.mock.calls.find(
      (call: any[]) => call[0].status === 'completed'
    );
    expect(completedCall).toBeDefined();
    const summary = completedCall![0].summary;
    expect(summary.seedTotal).toBe(1);
    expect(summary.seedResolved).toBe(1);
    expect(summary.seedFailed).toEqual([]);
  });

  it('should fall back to title search when DOI lookup fails', async () => {
    const seedWork: Work & { projectId: string } = {
      id: 'temp_key_testpaper',
      projectId,
      title: 'A Test Paper Without DOI',
      publicationYear: 2020,
      type: 'journal-article',
      authors: [],
      citedByCount: 0,
      referencedWorksIds: [],
      collectionDepth: 0,
      isSeed: true,
      bibtexKey: 'testpaper',
      fetchedAt: Date.now(),
    };
    await db.works.put(seedWork);

    // No DOI, so fetchWorkByDoi should not be called.
    // searchWorkByTitle should be called instead.
    (openAlexClient.searchWorkByTitle as any).mockResolvedValueOnce({
      id: 'https://openalex.org/W444',
      title: 'A Test Paper Without DOI',
      publication_year: 2020,
      type: 'journal-article',
      authorships: [],
      cited_by_count: 15,
      referenced_works: ['https://openalex.org/W555'],
    });

    // Mock for depth 1
    (openAlexClient.fetchWorksByIds as any).mockResolvedValueOnce([
      {
        id: 'https://openalex.org/W555',
        title: 'Referenced Paper',
        publication_year: 2019,
        type: 'journal-article',
        authorships: [],
        cited_by_count: 20,
        referenced_works: [],
      },
    ]);

    const onProgress = vi.fn();
    await runCollection({
      projectId,
      maxDepth: 1,
      maxWidth: 10,
      email: 'test@example.com',
      apiKey: null,
    }, onProgress);

    expect(openAlexClient.fetchWorkByDoi).not.toHaveBeenCalled();
    expect(openAlexClient.searchWorkByTitle).toHaveBeenCalledWith(
      'A Test Paper Without DOI',
      2020,
    );

    const works = await db.works.toArray();
    expect(works.length).toBe(2); // W444, W555

    const resolvedSeed = works.find(w => w.id === 'W444');
    expect(resolvedSeed).toBeDefined();
    expect(resolvedSeed!.isSeed).toBe(true);
  });

  it('should report failed seeds when resolution fails', async () => {
    const seedWork: Work & { projectId: string } = {
      id: 'temp_key_unknown',
      projectId,
      title: 'A Paper That Does Not Exist In OpenAlex',
      publicationYear: 2020,
      type: 'journal-article',
      authors: [],
      citedByCount: 0,
      referencedWorksIds: [],
      collectionDepth: 0,
      isSeed: true,
      fetchedAt: Date.now(),
    };
    await db.works.put(seedWork);

    // Both lookup methods fail
    (openAlexClient.searchWorkByTitle as any).mockResolvedValueOnce(null);

    const onProgress = vi.fn();
    await runCollection({
      projectId,
      maxDepth: 1,
      maxWidth: 10,
      email: 'test@example.com',
      apiKey: null,
    }, onProgress);

    // Verify the summary reports the failure
    const completedCall = onProgress.mock.calls.find(
      (call: any[]) => call[0].status === 'completed'
    );
    expect(completedCall).toBeDefined();
    const summary = completedCall![0].summary;
    expect(summary.seedResolved).toBe(0);
    expect(summary.seedFailed).toEqual(['A Paper That Does Not Exist In OpenAlex']);
  });

  // ─── Existing recursive collection tests (with pre-resolved seeds) ───

  it('should collect referenced works up to maxDepth and save edges', async () => {
    // Pre-resolved seed (already has OpenAlex ID)
    const seedWork: Work & { projectId: string } = {
      id: 'W1',
      projectId,
      title: 'Seed Paper',
      publicationYear: 2020,
      type: 'journal-article',
      authors: [],
      citedByCount: 10,
      referencedWorksIds: ['W2', 'W3'],
      collectionDepth: 0,
      isSeed: true,
      fetchedAt: Date.now(),
    };
    await db.works.put(seedWork);

    // Prepare mock responses for Depth 1
    const mockResponses = [
      {
        id: 'https://openalex.org/W2',
        title: 'Ref Paper 2',
        publication_year: 2019,
        type: 'journal-article',
        authorships: [],
        cited_by_count: 5,
        referenced_works: [], // Stops here
      },
      {
        id: 'https://openalex.org/W3',
        title: 'Ref Paper 3',
        publication_year: 2018,
        type: 'journal-article',
        authorships: [],
        cited_by_count: 50,
        referenced_works: ['W4'], // Points to depth 2
      }
    ];
    
    // Prepare mock responses for Depth 2
    const mockResponsesDepth2 = [
      {
        id: 'https://openalex.org/W4',
        title: 'Ref Paper 4',
        publication_year: 2017,
        type: 'journal-article',
        authorships: [],
        cited_by_count: 100,
        referenced_works: [],
      }
    ];

    (openAlexClient.fetchWorksByIds as any)
      .mockResolvedValueOnce(mockResponses)      // Call 1 for Depth 1
      .mockResolvedValueOnce(mockResponsesDepth2); // Call 2 for Depth 2

    // Run collection
    const onProgress = vi.fn();
    await runCollection({
      projectId,
      maxDepth: 2,
      maxWidth: 10,
      email: 'test@example.com',
      apiKey: null,
    }, onProgress);

    // Assertions
    const works = await db.works.toArray();
    expect(works.length).toBe(4); // W1, W2, W3, W4

    const depth1Works = works.filter(w => w.collectionDepth === 1);
    expect(depth1Works.map(w => w.id).sort()).toEqual(['W2', 'W3']);

    const depth2Works = works.filter(w => w.collectionDepth === 2);
    expect(depth2Works.map(w => w.id)).toEqual(['W4']);

    const edges = await db.edges.toArray();
    expect(edges.length).toBe(3); // W1->W2, W1->W3, W3->W4
    expect(edges.map(e => e.id).sort()).toEqual(['W1->W2', 'W1->W3', 'W3->W4']);

    expect(onProgress).toHaveBeenCalledWith(expect.objectContaining({ status: 'completed' }));
  });

  it('should respect maxWidth by picking top cited papers', async () => {
    // Insert seed work pointing to 3 works
    await db.works.put({
      id: 'W1', projectId, title: 'Seed', publicationYear: 2020, type: 'article',
      authors: [], citedByCount: 10, referencedWorksIds: ['W2', 'W3', 'W4'],
      collectionDepth: 0, isSeed: true, fetchedAt: Date.now(),
    });

    // W2 has 10 citations, W3 has 5, W4 has 20
    const mockResponses = [
      { id: 'https://openalex.org/W2', cited_by_count: 10, authorships: [], referenced_works: [] },
      { id: 'https://openalex.org/W3', cited_by_count: 5, authorships: [], referenced_works: [] },
      { id: 'https://openalex.org/W4', cited_by_count: 20, authorships: [], referenced_works: [] },
    ];
    (openAlexClient.fetchWorksByIds as any).mockResolvedValueOnce(mockResponses);

    const onProgress = vi.fn();
    await runCollection({
      projectId,
      maxDepth: 1,
      maxWidth: 2, // Only keep top 2
      email: 'test@example.com',
      apiKey: null,
    }, onProgress);

    const works = await db.works.toArray();
    // Seed + Top 2 = 3 works. W4 (20), W2 (10)
    expect(works.length).toBe(3);
    const collectedIds = works.filter(w => !w.isSeed).map(w => w.id).sort();
    expect(collectedIds).toEqual(['W2', 'W4']);

    // Edges should only be created for kept works
    const edges = await db.edges.toArray();
    expect(edges.length).toBe(2);
    expect(edges.map(e => e.id).sort()).toEqual(['W1->W2', 'W1->W4']);
  });
});
