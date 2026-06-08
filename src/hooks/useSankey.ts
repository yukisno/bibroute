import { useMemo } from 'react';
import { useProjectStore } from '../stores/projectStore';
import { useSankeyStore } from '../stores/sankeyStore';
import { Work } from '../models/Work';

export interface SankeyNodeData {
  id: string;
  name: string;
  yearBin: number;
  value: number; // number of works
  originalCount: number;
  surveyCount: number;
  works: Work[];
}

export interface SankeyLinkData {
  source: string;
  target: string;
  value: number;
}

function computeCitationThreshold(citedByCounts: number[], percentile: number): number {
  if (percentile >= 100 || citedByCounts.length === 0) return 0;
  const sorted = [...citedByCounts].sort((a, b) => a - b);
  const idx = Math.floor(sorted.length * (1 - percentile / 100));
  return sorted[Math.min(idx, sorted.length - 1)];
}

export const useSankey = () => {
  const { works, edges } = useProjectStore();
  const { 
    yearBinSize, labelType, 
    depthRange, citationPercentile, yearRange, minLinkWeight, paperTypeFilter
  } = useSankeyStore();

  const data = useMemo(() => {
    if (works.length === 0) return { nodes: [], links: [] };

    const nodesMap = new Map<string, SankeyNodeData>();
    const linksMap = new Map<string, number>();

    // Helper to get label
    const getLabel = (w: Work) => {
      if (labelType === 'keyword') {
        return (w.keywords && w.keywords.length > 0) ? w.keywords[0] : 'Unknown Keyword';
      }
      if (labelType === 'venue') {
        return w.sourceName || 'Unknown Venue';
      }
      if (labelType === 'llm_cluster') {
        return w.llmClusterLabel || '未分類 (Unclustered)';
      }
      if (labelType === 'llm_task_evolution') {
        return w.llmAnalysis?.task || 'Unknown Task';
      }
      if (labelType === 'llm_method_evolution') {
        return w.llmAnalysis?.method || 'Unknown Method';
      }
      return 'Unknown';
    };

    // Filter works
    const [minDepth, maxDepth] = depthRange;
    const [minYear, maxYear] = yearRange;
    
    const allCitations = works.map(w => w.citedByCount || 0);
    const citationThreshold = computeCitationThreshold(allCitations, citationPercentile);

    const filteredWorks = works.filter(w => {
      if (w.isSeed) return true;
      const depthOk = w.collectionDepth >= minDepth && w.collectionDepth <= maxDepth;
      const citedOk = (w.citedByCount || 0) >= citationThreshold;
      const yearOk = (w.publicationYear || 0) >= minYear && (w.publicationYear || 9999) <= maxYear;
      let paperTypeOk = true;
      if (paperTypeFilter !== 'All') {
        const pType = w.llmAnalysis?.paperType || 'Unknown';
        if (paperTypeFilter === 'Original' && pType !== 'Original') paperTypeOk = false;
        if (paperTypeFilter === 'Survey' && pType !== 'Survey') paperTypeOk = false;
      }
      return depthOk && citedOk && yearOk && paperTypeOk;
    });

    if (labelType === 'llm_hierarchy') {
      const activeNodeIds = new Set<string>();
      
      filteredWorks.forEach(w => {
        if (!w.llmAnalysis) return;
        const dNode = `D::${w.llmAnalysis.domain}`;
        const tNode = `T::${w.llmAnalysis.task}`;
        const mNode = `M::${w.llmAnalysis.method}`;

        if (!nodesMap.has(dNode)) nodesMap.set(dNode, { id: dNode, name: w.llmAnalysis.domain, yearBin: 1, value: 0, originalCount: 0, surveyCount: 0, works: [] });
        if (!nodesMap.has(tNode)) nodesMap.set(tNode, { id: tNode, name: w.llmAnalysis.task, yearBin: 2, value: 0, originalCount: 0, surveyCount: 0, works: [] });
        if (!nodesMap.has(mNode)) nodesMap.set(mNode, { id: mNode, name: w.llmAnalysis.method, yearBin: 3, value: 0, originalCount: 0, surveyCount: 0, works: [] });

        nodesMap.get(dNode)!.value += 1;
        nodesMap.get(tNode)!.value += 1;
        nodesMap.get(mNode)!.value += 1;
        const isSurvey = w.llmAnalysis.paperType === 'Survey';
        if (isSurvey) {
          nodesMap.get(dNode)!.surveyCount += 1;
          nodesMap.get(tNode)!.surveyCount += 1;
          nodesMap.get(mNode)!.surveyCount += 1;
        } else if (w.llmAnalysis.paperType === 'Original') {
          nodesMap.get(dNode)!.originalCount += 1;
          nodesMap.get(tNode)!.originalCount += 1;
          nodesMap.get(mNode)!.originalCount += 1;
        }
        nodesMap.get(dNode)!.works.push(w);
        nodesMap.get(tNode)!.works.push(w);
        nodesMap.get(mNode)!.works.push(w);

        const link1 = `${dNode}->${tNode}`;
        const link2 = `${tNode}->${mNode}`;
        linksMap.set(link1, (linksMap.get(link1) || 0) + 1);
        linksMap.set(link2, (linksMap.get(link2) || 0) + 1);
      });

      const links = Array.from(linksMap.entries()).map(([id, value]) => {
        const [source, target] = id.split('->');
        return { source, target, value };
      });

      links.forEach(l => {
        activeNodeIds.add(l.source);
        activeNodeIds.add(l.target);
      });
      const nodes = Array.from(nodesMap.values()).filter(n => activeNodeIds.has(n.id));

      return { nodes, links };
    }

    const workIdSet = new Set(filteredWorks.map(w => w.id));

    // 1. Assign works to nodes
    const workToNodeId = new Map<string, string>();

    filteredWorks.forEach(w => {
      if (!w.publicationYear) return;
      
      const binStart = Math.floor(w.publicationYear / yearBinSize) * yearBinSize;
      const label = getLabel(w);
      const nodeId = `${binStart}::${label}`;

      workToNodeId.set(w.id, nodeId);

      if (!nodesMap.has(nodeId)) {
        nodesMap.set(nodeId, {
          id: nodeId,
          name: label,
          yearBin: binStart,
          value: 0,
          originalCount: 0,
          surveyCount: 0,
          works: [],
        });
      }
      
      const node = nodesMap.get(nodeId)!;
      node.value += 1;
      const isSurvey = w.llmAnalysis?.paperType === 'Survey';
      if (isSurvey) {
        node.surveyCount += 1;
      } else if (w.llmAnalysis?.paperType === 'Original') {
        node.originalCount += 1;
      }
      node.works.push(w);
    });

    // 2. Aggregate edges
    edges.forEach(e => {
      // Only process edges where both endpoints are in our filtered set
      if (!workIdSet.has(e.citingWorkId) || !workIdSet.has(e.citedWorkId)) return;

      const citingNodeId = workToNodeId.get(e.citingWorkId);
      const citedNodeId = workToNodeId.get(e.citedWorkId);

      if (citingNodeId && citedNodeId && citingNodeId !== citedNodeId) {
        const citingNode = nodesMap.get(citingNodeId)!;
        const citedNode = nodesMap.get(citedNodeId)!;

        // DAG constraint: Flow from older to newer
        if (citedNode.yearBin < citingNode.yearBin) {
          const linkId = `${citedNodeId}->${citingNodeId}`;
          linksMap.set(linkId, (linksMap.get(linkId) || 0) + 1);
        }
      }
    });

    // 3. Format for D3 and apply link weight filter
    const links = Array.from(linksMap.entries())
      .filter(([_, value]) => value >= minLinkWeight)
      .map(([id, value]) => {
        const [source, target] = id.split('->');
        return { source, target, value };
      });

    // 4. Remove nodes that end up with no links (optional, but helps performance and cleans up visual)
    const activeNodeIds = new Set<string>();
    links.forEach(l => {
      activeNodeIds.add(l.source);
      activeNodeIds.add(l.target);
    });
    
    const nodes = Array.from(nodesMap.values()).filter(n => activeNodeIds.has(n.id));

    return { nodes, links };

  }, [works, edges, yearBinSize, labelType, depthRange, citationPercentile, yearRange, minLinkWeight, paperTypeFilter]);

  return data;
};
