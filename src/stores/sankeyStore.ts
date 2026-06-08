import { create } from 'zustand';

export type CitationPercentile = 100 | 80 | 50 | 30 | 10 | 5;

interface SankeyState {
  yearBinSize: number; // 1, 3, 5, 10
  labelType: 'keyword' | 'venue' | 'icoreRank' | 'llm_cluster' | 'llm_hierarchy' | 'llm_task_evolution' | 'llm_method_evolution';
  
  // Filters
  depthRange: [number, number];
  citationPercentile: CitationPercentile;
  yearRange: [number, number];
  minLinkWeight: number;
  paperTypeFilter: 'All' | 'Original' | 'Survey';

  setYearBinSize: (size: number) => void;
  setLabelType: (type: 'keyword' | 'venue' | 'icoreRank' | 'llm_cluster' | 'llm_hierarchy' | 'llm_task_evolution' | 'llm_method_evolution') => void;
  setDepthRange: (range: [number, number]) => void;
  setCitationPercentile: (percentile: CitationPercentile) => void;
  setYearRange: (range: [number, number]) => void;
  setMinLinkWeight: (weight: number) => void;
  setPaperTypeFilter: (filter: 'All' | 'Original' | 'Survey') => void;
}

export const useSankeyStore = create<SankeyState>((set) => ({
  yearBinSize: 5,
  labelType: 'keyword',

  depthRange: [0, 10],
  citationPercentile: 100,
  yearRange: [2000, new Date().getFullYear()],
  minLinkWeight: 1,
  paperTypeFilter: 'All',

  setYearBinSize: (size) => set({ yearBinSize: size }),
  setLabelType: (type) => set({ labelType: type }),
  setDepthRange: (range) => set({ depthRange: range }),
  setCitationPercentile: (percentile) => set({ citationPercentile: percentile }),
  setYearRange: (range) => set({ yearRange: range }),
  setMinLinkWeight: (weight) => set({ minLinkWeight: weight }),
  setPaperTypeFilter: (filter) => set({ paperTypeFilter: filter }),
}));
