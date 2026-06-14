/* eslint-disable @typescript-eslint/no-explicit-any */
import { useEffect, useRef, useState, useMemo, useCallback } from 'react';
import cytoscape, { Core, NodeDefinition, EdgeDefinition } from 'cytoscape';
// @ts-expect-error fcose lacks types
import fcose from 'cytoscape-fcose';
import { useGraphStore } from '../stores/graphStore';
import { useProjectStore } from '../stores/projectStore';

// Register fcose layout
cytoscape.use(fcose);

// ──────────────────────────────────────────────────────────────
// Adaptive quality thresholds
// ──────────────────────────────────────────────────────────────
const TIER_HIGH_MAX  = 500;
const TIER_MED_MAX   = 2000;

type QualityTier = 'high' | 'medium' | 'low';

function getQualityTier(nodeCount: number): QualityTier {
  if (nodeCount <= TIER_HIGH_MAX) return 'high';
  if (nodeCount <= TIER_MED_MAX) return 'medium';
  return 'low';
}

/**
 * Compute the citation threshold for a given percentile.
 * "Top 5%" means keep only works whose citedByCount is in the top 5%.
 */
function computeCitationThreshold(citedByCounts: number[], percentile: number): number {
  if (percentile >= 100 || citedByCounts.length === 0) return 0;
  const sorted = [...citedByCounts].sort((a, b) => a - b);
  // Top N% → threshold at the (100-N)th percentile
  const idx = Math.floor(sorted.length * (1 - percentile / 100));
  return sorted[Math.min(idx, sorted.length - 1)];
}

export const useCytoscape = () => {
  const containerRef = useRef<HTMLDivElement>(null);
  const cyRef = useRef<Core | null>(null);
  const { works, edges } = useProjectStore();
  const {
    layoutName, nodeSizeMetric, setSelectedNodeId,
    depthRange, citationPercentile, yearRange,
  } = useGraphStore();
  
  const [isRendering, setIsRendering] = useState(false);

  // ── Filter works and edges ──────────────────────────────────
  const { filteredWorks, filteredEdges } = useMemo(() => {
    const [minDepth, maxDepth] = depthRange;
    const [minYear, maxYear] = yearRange;

    // Compute citation threshold from percentile
    const allCitations = works.map(w => w.citedByCount || 0);
    const threshold = computeCitationThreshold(allCitations, citationPercentile);

    const fw = works.filter(w => {
      // Always keep seeds regardless of filters
      if (w.isSeed) return true;
      const depthOk = w.collectionDepth >= minDepth && w.collectionDepth <= maxDepth;
      const citedOk = (w.citedByCount || 0) >= threshold;
      const yearOk = (w.publicationYear || 0) >= minYear && (w.publicationYear || 9999) <= maxYear;
      return depthOk && citedOk && yearOk;
    });

    const workIdSet = new Set(fw.map(w => w.id));
    const fe = edges.filter(e => workIdSet.has(e.citingWorkId) && workIdSet.has(e.citedWorkId));

    return { filteredWorks: fw, filteredEdges: fe };
  }, [works, edges, depthRange, citationPercentile, yearRange]);

  // ── Quality tier ────────────────────────────────────────────
  const tier = useMemo<QualityTier>(
    () => getQualityTier(filteredWorks.length),
    [filteredWorks.length],
  );

  // ── Initialize Cytoscape ───────────────────────────────────
  useEffect(() => {
    if (!containerRef.current) return;

    const cy = cytoscape({
      container: containerRef.current,
      elements: [],
      style: getStyles(tier),
      wheelSensitivity: 0.2,
      textureOnViewport: tier !== 'high',
      hideEdgesOnViewport: tier === 'low',
      hideLabelsOnViewport: tier !== 'high',
    });

    cy.on('tap', 'node', (e) => {
      setSelectedNodeId(e.target.id());
    });
    cy.on('tap', (e) => {
      if (e.target === cy) setSelectedNodeId(null);
    });

    // LOD: show/hide labels on zoom
    cy.on('zoom', () => {
      applyLabelLOD(cy, tier);
    });

    cyRef.current = cy;

    return () => {
      cy.destroy();
      cyRef.current = null;
    };
  }, []);

  // ── Layout runner ──────────────────────────────────────────
  const runLayout = useCallback(() => {
    const cy = cyRef.current;
    if (!cy || cy.elements().length === 0) {
      setIsRendering(false);
      return;
    }

    setIsRendering(true);
    const nodeCount = cy.nodes().length;
    const currentTier = getQualityTier(nodeCount);
    
     
    let options: any;

    if (layoutName === 'timeline') {
      // ── Timeline layout: X = publication year, Y = spread ──
      const allNodes = cy.nodes();
      const years = allNodes.map(n => n.data('year') as number).filter(y => y > 0);
      const minYear = Math.min(...years, 2000);
      const maxYear = Math.max(...years, 2025);
      const yearSpan = maxYear - minYear || 1;
      const canvasWidth = cy.width() || 1200;
      const canvasHeight = cy.height() || 800;
      const padding = 60;
      const usableWidth = canvasWidth - padding * 2;

      // Group nodes by year to distribute Y positions
      const yearGroups = new Map<number, number>();
      const yearCounters = new Map<number, number>();
      allNodes.forEach(n => {
        const y = n.data('year') || minYear;
        yearGroups.set(y, (yearGroups.get(y) || 0) + 1);
      });
      // Reset counters
      yearGroups.forEach((_, y) => yearCounters.set(y, 0));

      options = {
        name: 'preset',
         
        positions: (node: any) => {
          const year = node.data('year') || minYear;
          const x = padding + ((year - minYear) / yearSpan) * usableWidth;

          // Distribute nodes vertically within each year column
          const total = yearGroups.get(year) || 1;
          const idx = yearCounters.get(year) || 0;
          yearCounters.set(year, idx + 1);

          const ySpacing = (canvasHeight - padding * 2) / Math.max(total, 1);
          const y = padding + idx * ySpacing + ySpacing / 2;

          return { x, y };
        },
        animate: currentTier === 'high',
        animationDuration: currentTier === 'high' ? 500 : 0,
        fit: true,
        padding: 30,
        stop: () => setIsRendering(false),
      };
    } else if (layoutName === 'fcose') {
      options = {
        name: 'fcose',
        quality: currentTier === 'high' ? 'default' : 'draft',
        randomize: true,
        animate: currentTier === 'high',
        animationDuration: currentTier === 'high' ? 1000 : 0,
        fit: true,
        padding: 30,
        sampleSize: currentTier === 'low' ? 100 : 25,
        nodeSeparation: currentTier === 'low' ? 200 : 75,
        idealEdgeLength: currentTier === 'low' ? 150 : 50,
        stop: () => setIsRendering(false),
      };
    } else {
      options = {
        name: layoutName,
        animate: currentTier === 'high',
        animationDuration: currentTier === 'high' ? 1000 : 0,
        stop: () => setIsRendering(false),
      };
    }

    const layout = cy.layout(options);
    layout.run();
  }, [layoutName]);

  // ── Update elements when data or filters change ─────────────
  useEffect(() => {
    const cy = cyRef.current;
    if (!cy) return;

    setIsRendering(true);

    // Re-apply style for current tier
     
    cy.style(getStyles(tier) as any);

    const maxCited = Math.max(...filteredWorks.map(w => w.citedByCount || 0), 1);
    
    const nodes: NodeDefinition[] = filteredWorks.map(w => {
      let size = 20;
      if (nodeSizeMetric === 'citedByCount') {
        const normalized = (w.citedByCount || 0) / maxCited;
        size = 15 + (normalized * 40);
      }

      return {
        data: {
          id: w.id,
          label: w.title ? (w.title.length > 20 ? w.title.substring(0, 20) + '...' : w.title) : 'Unknown',
          size,
          depth: w.collectionDepth,
          year: w.publicationYear || 0,
        },
        classes: w.isSeed ? 'seed' : '',
      };
    });

    const cytoscapeEdges: EdgeDefinition[] = filteredEdges.map(e => ({
      data: {
        id: e.id,
        source: e.citingWorkId,
        target: e.citedWorkId,
      }
    }));

    cy.elements().remove();
    cy.add([...nodes, ...cytoscapeEdges]);

    applyLabelLOD(cy, tier);
    runLayout();
  }, [filteredWorks, filteredEdges, nodeSizeMetric, tier, runLayout]);

  // ── Re-run layout when layoutName changes ──────────────────
  useEffect(() => {
    runLayout();
  }, [runLayout]);;

  return {
    containerRef,
    isRendering,
    filteredNodeCount: filteredWorks.length,
    filteredEdgeCount: filteredEdges.length,
    qualityTier: tier,
  };
};

// ──────────────────────────────────────────────────────────────
// Helpers
// ──────────────────────────────────────────────────────────────

function applyLabelLOD(cy: Core, tier: QualityTier) {
  if (tier === 'high') return;

  const zoom = cy.zoom();
  const showLabels = zoom > (tier === 'medium' ? 1.2 : 2.0);

  cy.nodes().forEach(node => {
    if (showLabels) {
      node.style('label', node.data('label'));
    } else {
      node.style('label', '');
    }
  });
}

function getStyles(tier: QualityTier) {
  const edgeCurveStyle = tier === 'high' ? 'bezier' : 'haystack';
  const edgeOpacity = tier === 'high' ? 0.6 : tier === 'medium' ? 0.35 : 0.2;
  const showLabels = tier === 'high';
  const arrowShape = tier === 'high' ? 'triangle' : 'none';

  return [
    {
      selector: 'node',
      style: {
        'background-color': '#6366f1',
        'label': showLabels ? 'data(label)' : '',
        'color': '#f8fafc',
        'text-valign': 'center' as const,
        'text-halign': 'right' as const,
        'font-size': '10px',
        'font-family': 'Outfit, sans-serif',
        'text-outline-color': '#0f172a',
        'text-outline-width': 2,
        'width': 'data(size)',
        'height': 'data(size)',
        'border-width': 1,
        'border-color': '#e2e8f0',
        'min-zoomed-font-size': tier === 'high' ? 0 : 12,
      }
    },
    {
      selector: 'node.seed',
      style: {
        'background-color': '#ec4899',
        'border-color': '#fbcfe8',
        'border-width': 2,
      }
    },
    {
      selector: 'edge',
      style: {
        'width': 1,
        'line-color': '#334155',
        'target-arrow-color': '#334155',
        'target-arrow-shape': arrowShape,
         
        'curve-style': edgeCurveStyle as any,
        'opacity': edgeOpacity,
      }
    },
    {
      selector: 'node:selected',
      style: {
        'background-color': '#22d3ee',
        'border-width': 4,
        'border-color': '#cffafe',
        'label': 'data(label)',
      }
    },
    {
      selector: 'edge:selected',
      style: {
        'line-color': '#22d3ee',
        'target-arrow-color': '#22d3ee',
        'width': 3,
        'opacity': 1,
        'z-index': 9999,
      }
    }
  ];
}
