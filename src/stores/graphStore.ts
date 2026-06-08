import { create } from 'zustand';

// Percentile options for citation filter (show top N%)
export type CitationPercentile = 100 | 80 | 50 | 30 | 10 | 5;

export interface GraphState {
  selectedNodeId: string | null;
  layoutName: 'fcose' | 'cose' | 'concentric' | 'circle' | 'grid' | 'timeline';
  nodeSizeMetric: 'citedByCount' | 'pagerank' | 'uniform';
  edgeWeightMetric: 'uniform' | 'similarity';

  // Filters
  depthRange: [number, number];
  citationPercentile: CitationPercentile;  // Show top N% by cited_by_count
  yearRange: [number, number];             // [minYear, maxYear] inclusive

  // Actions
  setSelectedNodeId: (id: string | null) => void;
  setLayoutName: (name: GraphState['layoutName']) => void;
  setNodeSizeMetric: (metric: 'citedByCount' | 'pagerank' | 'uniform') => void;
  setEdgeWeightMetric: (metric: 'uniform' | 'similarity') => void;
  setDepthRange: (range: [number, number]) => void;
  setCitationPercentile: (percentile: CitationPercentile) => void;
  setYearRange: (range: [number, number]) => void;
}

export const useGraphStore = create<GraphState>((set) => ({
  selectedNodeId: null,
  layoutName: 'fcose',
  nodeSizeMetric: 'citedByCount',
  edgeWeightMetric: 'uniform',

  // Default filters: show everything
  depthRange: [0, 10],
  citationPercentile: 100,
  yearRange: [2000, new Date().getFullYear()],

  setSelectedNodeId: (id) => set({ selectedNodeId: id }),
  setLayoutName: (name) => set({ layoutName: name }),
  setNodeSizeMetric: (metric) => set({ nodeSizeMetric: metric }),
  setEdgeWeightMetric: (metric) => set({ edgeWeightMetric: metric }),
  setDepthRange: (range) => set({ depthRange: range }),
  setCitationPercentile: (percentile) => set({ citationPercentile: percentile }),
  setYearRange: (range) => set({ yearRange: range }),
}));
