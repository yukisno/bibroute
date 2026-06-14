// @ts-expect-error ml-kmeans lacks type definitions
import kmeans from 'ml-kmeans';

export interface ClusterResult {
  clusterIndex: number;
  workId: string;
}

/**
 * Clusters a set of documents based on their embeddings using K-Means.
 * 
 * @param workIds The list of work IDs corresponding to the embeddings
 * @param embeddings The list of vector embeddings
 * @param k The desired number of clusters (defaults to Math.ceil(sqrt(N / 2)) or max 20)
 */
export function clusterDocuments(
  workIds: string[], 
  embeddings: number[][],
  k?: number
): ClusterResult[] {
  if (workIds.length === 0) return [];
  if (workIds.length !== embeddings.length) {
    throw new Error('Mismatched workIds and embeddings length');
  }

  // Determine K if not provided
  let numClusters = k;
  if (!numClusters) {
    // A rule of thumb for document clustering:
    numClusters = Math.max(1, Math.ceil(Math.sqrt(workIds.length / 2)));
    // Cap to a maximum to avoid too many LLM calls
    numClusters = Math.min(numClusters, 15);
    // Cannot be more than the number of documents
    numClusters = Math.min(numClusters, workIds.length);
  }

  // ml-kmeans requires array of arrays
  const result = kmeans(embeddings, numClusters, {
    maxIterations: 50,
    tolerance: 1e-4,
    initialization: 'kmeans++'
  });

  const clusters: ClusterResult[] = [];
  for (let i = 0; i < workIds.length; i++) {
    clusters.push({
      workId: workIds[i],
      clusterIndex: result.clusters[i]
    });
  }

  return clusters;
}

/**
 * Finds the "centroid" (most representative) document for each cluster.
 * Returns a map from clusterIndex -> representative workId.
 */
export function findClusterRepresentatives(
  clusters: ClusterResult[],
  embeddings: number[][]
): Record<number, string> {
  const reps: Record<number, string> = {};
  
  // Group by cluster
  const clusterGroups = new Map<number, { index: number, workId: string }[]>();
  for (let i = 0; i < clusters.length; i++) {
    const c = clusters[i];
    if (!clusterGroups.has(c.clusterIndex)) {
      clusterGroups.set(c.clusterIndex, []);
    }
    clusterGroups.get(c.clusterIndex)!.push({ index: i, workId: c.workId });
  }

  for (const [clusterIdx, members] of clusterGroups.entries()) {
    if (members.length === 1) {
      reps[clusterIdx] = members[0].workId;
      continue;
    }

    // Calculate cluster centroid
    const dim = embeddings[0].length;
    const centroid = new Array(dim).fill(0);
    for (const m of members) {
      for (let d = 0; d < dim; d++) {
        centroid[d] += embeddings[m.index][d];
      }
    }
    for (let d = 0; d < dim; d++) {
      centroid[d] /= members.length;
    }

    // Find the member closest to centroid (Cosine similarity)
    let bestWorkId = members[0].workId;
    let bestDist = Infinity;

    for (const m of members) {
      const vec = embeddings[m.index];
      let dist = 0;
      // Euclidean distance is fine here since vectors are already normalized from Transformers.js
      for (let d = 0; d < dim; d++) {
        dist += Math.pow(vec[d] - centroid[d], 2);
      }
      if (dist < bestDist) {
        bestDist = dist;
        bestWorkId = m.workId;
      }
    }

    reps[clusterIdx] = bestWorkId;
  }

  return reps;
}
