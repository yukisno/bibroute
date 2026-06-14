/* eslint-disable @typescript-eslint/no-explicit-any */
import { db } from '../../db/db';
import { openAlexClient, mapWorkResponseToWork } from './client';
import { CitationEdge } from '../../models/CitationEdge';

export interface CollectorConfig {
  projectId: string;
  maxDepth: number;
  maxWidth: number;
  email: string | null;
  apiKey: string | null;
  direction?: 'backward' | 'forward' | 'both';
}

export interface CollectionSummary {
  seedTotal: number;
  seedResolved: number;
  seedFailed: string[];         // Titles of seeds that could not be resolved
  collectedPerDepth: number[];  // Number of works collected at each depth
  edgesCreated: number;
  totalWorks: number;
}

export interface CollectionProgress {
  status: 'starting' | 'resolving' | 'running' | 'completed' | 'error';
  currentDepth: number;
  processedCount: number;
  totalCount: number;
  message?: string;
  summary?: CollectionSummary;
}

/**
 * Phase 0: Resolve seed works from temporary BibTeX IDs to full OpenAlex records.
 * Seeds parsed from BibTeX have IDs like "temp_doi_10.1234/..." or "temp_key_smith2020".
 * This phase looks them up in OpenAlex (by DOI or title search) and replaces the
 * temporary records with full records that include referencedWorksIds.
 */
async function resolveSeeds(
  projectId: string,
  onProgress: (progress: CollectionProgress) => void,
): Promise<{ resolved: number; failed: string[] }> {
  // Find all unresolved seeds (temp_ prefix IDs)
  const allSeeds = await db.works
    .where('projectId').equals(projectId)
    .filter(w => w.isSeed && w.id.startsWith('temp_'))
    .toArray();

  if (allSeeds.length === 0) {
    return { resolved: 0, failed: [] };
  }

  onProgress({
    status: 'resolving',
    currentDepth: 0,
    processedCount: 0,
    totalCount: allSeeds.length,
    message: `${allSeeds.length} 件のシード文献をOpenAlexで解決中...`,
  });

  let resolvedCount = 0;
  const failedTitles: string[] = [];

  for (let i = 0; i < allSeeds.length; i++) {
    const seed = allSeeds[i];

    onProgress({
      status: 'resolving',
      currentDepth: 0,
      processedCount: i,
      totalCount: allSeeds.length,
      message: `シード解決中 (${i + 1}/${allSeeds.length}): ${seed.title.slice(0, 50)}...`,
    });

    try {
      let apiResponse = null;

      // Strategy 1: Look up by DOI (most reliable)
      if (seed.doi) {
        try {
          apiResponse = await openAlexClient.fetchWorkByDoi(seed.doi);
        } catch {
          // DOI lookup failed, fall through to title search
        }
      }

      // Strategy 2: Search by title + year (fallback)
      if (!apiResponse) {
        apiResponse = await openAlexClient.searchWorkByTitle(
          seed.title,
          seed.publicationYear,
        );
      }

      if (apiResponse) {
        // Map API response to our Work model, preserving seed metadata
        const resolvedWork = mapWorkResponseToWork(apiResponse, true, 0);
        const fullWork = {
          ...resolvedWork,
          projectId,
          bibtexKey: seed.bibtexKey, // Preserve user's BibTeX key
        };

        // Replace the temporary record with the resolved one
        await db.transaction('rw', db.works, async () => {
          // Delete the old temp record
          await db.works.delete([projectId, seed.id]);
          // Insert the resolved record
          await db.works.put(fullWork);
        });

        resolvedCount++;
      } else {
        failedTitles.push(seed.title);
      }
    } catch (err: any) {
      console.warn(`Failed to resolve seed "${seed.title}":`, err.message);
      failedTitles.push(seed.title);
    }
  }

  return { resolved: resolvedCount, failed: failedTitles };
}

export async function runCollection(
  config: CollectorConfig,
  onProgress: (progress: CollectionProgress) => void
) {
  openAlexClient.setCredentials(config.email, config.apiKey);

  const summary: CollectionSummary = {
    seedTotal: 0,
    seedResolved: 0,
    seedFailed: [],
    collectedPerDepth: [],
    edgesCreated: 0,
    totalWorks: 0,
  };

  try {
    onProgress({
      status: 'starting',
      currentDepth: 0,
      processedCount: 0,
      totalCount: 0,
      message: '収集を開始します...',
    });

    // ──────────────────────────────────────────────────────────────
    // Phase 0: Resolve seed works (temp_ IDs → OpenAlex IDs)
    // ──────────────────────────────────────────────────────────────
    const allSeeds = await db.works
      .where('projectId').equals(config.projectId)
      .filter(w => w.isSeed)
      .toArray();

    summary.seedTotal = allSeeds.length;

    // Check if there are unresolved seeds
    const unresolvedSeeds = allSeeds.filter(w => w.id.startsWith('temp_'));
    if (unresolvedSeeds.length > 0) {
      const seedResult = await resolveSeeds(config.projectId, onProgress);
      summary.seedResolved = seedResult.resolved;
      summary.seedFailed = seedResult.failed;

      onProgress({
        status: 'resolving',
        currentDepth: 0,
        processedCount: summary.seedResolved,
        totalCount: summary.seedTotal,
        message: `シード解決完了: ${summary.seedResolved}/${unresolvedSeeds.length} 件成功`,
      });
    } else {
      // All seeds already resolved (e.g. re-running collection)
      summary.seedResolved = allSeeds.length;
    }

    // ──────────────────────────────────────────────────────────────
    // Phase 1..N: Recursive citation collection
    // ──────────────────────────────────────────────────────────────
    for (let currentDepth = 1; currentDepth <= config.maxDepth; currentDepth++) {
      // Find works at the previous depth
      const previousLevelWorks = await db.works
        .where('projectId').equals(config.projectId)
        .filter(w => w.collectionDepth === currentDepth - 1)
        .toArray();

      if (previousLevelWorks.length === 0) {
        onProgress({
          status: 'running',
          currentDepth,
          processedCount: 0,
          totalCount: 0,
          message: `Depth ${currentDepth}: 展開する文献がありません。`,
        });
        summary.collectedPerDepth.push(0);
        break;
      }

      const direction = config.direction || 'backward';

      // Collect all referenced IDs from previous level works (Backward)
      const allReferencedIds = new Set<string>();
      const citingMap = new Map<string, string[]>(); // targetId -> array of citing sourceIds (Backward edge: sourceId -> targetId)

      if (direction === 'backward' || direction === 'both') {
        for (const work of previousLevelWorks) {
          if (!work.referencedWorksIds) continue;
          for (const refId of work.referencedWorksIds) {
            allReferencedIds.add(refId);
            if (!citingMap.has(refId)) {
              citingMap.set(refId, []);
            }
            citingMap.get(refId)!.push(work.id);
          }
        }
      }

      // Filter out IDs that are already in the DB for this project
      const existingWorks = await db.works.where('projectId').equals(config.projectId).toArray();
      const existingWorkIds = new Set(existingWorks.map(w => w.id));
      
      const idsToFetch = Array.from(allReferencedIds).filter(id => !existingWorkIds.has(id));

      const edgesToInsert: (CitationEdge & { projectId: string })[] = [];

      // Create edges for already existing referenced works
      for (const [citedId, citingIds] of citingMap.entries()) {
        if (existingWorkIds.has(citedId)) {
          for (const citingId of citingIds) {
            edgesToInsert.push({
              id: `${citingId}->${citedId}`,
              projectId: config.projectId,
              citingWorkId: citingId,
              citedWorkId: citedId,
            });
          }
        }
      }

      let newWorksResponses: any[] = [];

      if (idsToFetch.length > 0) {
        onProgress({
          status: 'running',
          currentDepth,
          processedCount: 0,
          totalCount: idsToFetch.length,
          message: `Depth ${currentDepth}: Backward - ${idsToFetch.length} 件の文献情報を取得中...`,
        });

        // Fetch backward references from OpenAlex API
        newWorksResponses = await openAlexClient.fetchWorksByIds(idsToFetch);
      }

      // ──────────────────────────────────────────────────────────────
      // Forward Citations (If requested)
      // ──────────────────────────────────────────────────────────────
      if (direction === 'forward' || direction === 'both') {
        // Collect IDs of previous level works
        const prevIds = previousLevelWorks.map(w => w.id);
        
        onProgress({
          status: 'running',
          currentDepth,
          processedCount: 0,
          totalCount: prevIds.length,
          message: `Depth ${currentDepth}: Forward - 未来の引用文献を検索中...`,
        });

        // Fetch works citing previous level works (max config.maxWidth * 2 to avoid explosion)
        const citingResponses = await openAlexClient.fetchCitingWorks(prevIds, config.maxWidth * 2);
        
        // Add to newWorksResponses, avoiding duplicates in the current fetch set
        const existingFetchedIds = new Set(newWorksResponses.map(r => r.id ? r.id.replace('https://openalex.org/', '') : ''));
        for (const resp of citingResponses) {
          const cleanId = resp.id ? resp.id.replace('https://openalex.org/', '') : '';
          if (!existingFetchedIds.has(cleanId) && !existingWorkIds.has(cleanId)) {
            newWorksResponses.push(resp);
            existingFetchedIds.add(cleanId);
          }
          
          // Note: openalex gives us the citing work. We need to construct edges from citingWork -> prevId.
          // Since the API response doesn't strictly pair the citing work to the exact prevId (due to | OR filter),
          // we look at its referenced_works.
          const refs = (resp.referenced_works || []).filter(Boolean).map(id => id.replace('https://openalex.org/', ''));
          for (const ref of refs) {
            if (prevIds.includes(ref)) {
              edgesToInsert.push({
                id: `${cleanId}->${ref}`,
                projectId: config.projectId,
                citingWorkId: cleanId,
                citedWorkId: ref,
              });
            }
          }
        }
      }

      if (newWorksResponses.length === 0 && edgesToInsert.length > 0) {
        await db.edges.bulkPut(edgesToInsert);
        summary.edgesCreated += edgesToInsert.length;
        summary.collectedPerDepth.push(0);
        continue;
      } else if (newWorksResponses.length === 0) {
        summary.collectedPerDepth.push(0);
        continue;
      }

      // 被引用数(cited_by_count)が0件の文献を除外（収集の爆発を防ぐため）
      newWorksResponses = newWorksResponses.filter(w => {
        const citedCount = w.cited_by_count || 0;
        return citedCount > 0;
      });

      // Apply max width limit per level based on cited_by_count
      newWorksResponses.sort((a, b) => (b.cited_by_count || 0) - (a.cited_by_count || 0));
      const worksToKeep = newWorksResponses.slice(0, config.maxWidth);

      const newWorks = worksToKeep.map(resp => {
        const mapped = mapWorkResponseToWork(resp, false, currentDepth);
        return { ...mapped, projectId: config.projectId };
      });

      onProgress({
        status: 'running',
        currentDepth,
        processedCount: newWorks.length,
        totalCount: idsToFetch.length,
        message: `Depth ${currentDepth}: ${newWorks.length} 件を保存中... (上位 ${config.maxWidth} 件に制限)`,
      });

      // Save works and edges
      await db.transaction('rw', db.works, db.edges, async () => {
        await db.works.bulkPut(newWorks);

        // We add edges for works that we just fetched (or already existed)
        // Note: worksToKeep are only a subset of what was referenced.
        const keptIds = new Set(worksToKeep.map(w => w.id ? w.id.replace('https://openalex.org/', '') : ''));
        
        for (const [citedId, citingIds] of citingMap.entries()) {
          // We add an edge if the citedId was kept (or already existed)
          if (keptIds.has(citedId) || existingWorkIds.has(citedId)) {
            for (const citingId of citingIds) {
              edgesToInsert.push({
                id: `${citingId}->${citedId}`,
                projectId: config.projectId,
                citingWorkId: citingId,
                citedWorkId: citedId,
              });
            }
          }
        }

        // Add edges that were found during forward search, if their nodes were kept
        const validEdgesToInsert = edgesToInsert.filter(edge => {
           // For backward: we just filtered citedId.
           // For forward: we need to ensure the citingWorkId is in keptIds or existingWorkIds
           // because forward edges are: cleanId (citingWorkId) -> ref (citedWorkId = prevId which exists)
           const citingExists = keptIds.has(edge.citingWorkId) || existingWorkIds.has(edge.citingWorkId);
           const citedExists = keptIds.has(edge.citedWorkId) || existingWorkIds.has(edge.citedWorkId);
           return citingExists && citedExists;
        });

        if (validEdgesToInsert.length > 0) {
          // Ignore duplicated edges by using bulkPut
          await db.edges.bulkPut(validEdgesToInsert);
        }
        summary.edgesCreated += validEdgesToInsert.length;
      });

      summary.collectedPerDepth.push(newWorks.length);
    }

    // Calculate final totals
    const finalWorks = await db.works.where('projectId').equals(config.projectId).toArray();
    summary.totalWorks = finalWorks.length;

    // Count total edges
    const finalEdges = await db.edges.where('projectId').equals(config.projectId).toArray();
    summary.edgesCreated = finalEdges.length;

    onProgress({
      status: 'completed',
      currentDepth: config.maxDepth,
      processedCount: 0,
      totalCount: 0,
      message: '収集が完了しました。',
      summary,
    });

  } catch (error: any) {
    onProgress({
      status: 'error',
      currentDepth: 0,
      processedCount: 0,
      totalCount: 0,
      message: `収集エラー: ${error.message}`,
      summary,
    });
  }
}
