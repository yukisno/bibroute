import { db } from '../../db/db';
import { Work } from '../../models/Work';

export interface BridgeWork {
  work: Work;
  bridgedSeedIds: string[]; // IDs of the seed works that this work cites
}

/**
 * Detects works in the local DB that bridge (cite) multiple Seed works.
 * 
 * A bridge work is defined as a work that has a citation edge (citingWorkId -> citedWorkId)
 * where the citingWorkId is the bridge work, and citedWorkId is a Seed work,
 * and this occurs for at least 2 distinct Seed works.
 */
export async function detectSeedBridges(projectId: string): Promise<BridgeWork[]> {
  // 1. Get all seed works for the project
  const seeds = await db.works
    .where('projectId').equals(projectId)
    .filter(w => w.isSeed)
    .toArray();

  const seedIds = new Set(seeds.map(s => s.id));

  if (seedIds.size < 2) {
    return []; // Cannot bridge if there are less than 2 seeds
  }

  // 2. Get all edges for the project
  const edges = await db.edges
    .where('projectId').equals(projectId)
    .toArray();

  // 3. Map citing work -> list of cited seed works
  const citingToSeedsMap = new Map<string, Set<string>>();

  for (const edge of edges) {
    // If the cited work is a seed, the citing work is a potential bridge
    if (seedIds.has(edge.citedWorkId)) {
      if (!citingToSeedsMap.has(edge.citingWorkId)) {
        citingToSeedsMap.set(edge.citingWorkId, new Set<string>());
      }
      citingToSeedsMap.get(edge.citingWorkId)!.add(edge.citedWorkId);
    }
  }

  // 4. Identify citing works that cite 2 or more seeds
  const bridgeWorkIds = new Set<string>();
  const bridgedIdsMap = new Map<string, string[]>();

  for (const [citingId, citedSeeds] of citingToSeedsMap.entries()) {
    if (citedSeeds.size >= 2) {
      bridgeWorkIds.add(citingId);
      bridgedIdsMap.set(citingId, Array.from(citedSeeds));
    }
  }

  if (bridgeWorkIds.size === 0) {
    return [];
  }

  // 5. Fetch the actual Work objects for the bridges
  const bridgeWorks = await db.works
    .where('projectId').equals(projectId)
    .filter(w => bridgeWorkIds.has(w.id))
    .toArray();

  // 6. Construct the result
  const results: BridgeWork[] = bridgeWorks.map(work => ({
    work,
    bridgedSeedIds: bridgedIdsMap.get(work.id) || [],
  }));

  // Sort by the number of bridged seeds (descending), then by cited_by_count
  results.sort((a, b) => {
    if (b.bridgedSeedIds.length !== a.bridgedSeedIds.length) {
      return b.bridgedSeedIds.length - a.bridgedSeedIds.length;
    }
    return (b.work.citedByCount || 0) - (a.work.citedByCount || 0);
  });

  return results;
}
