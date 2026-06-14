/* eslint-disable @typescript-eslint/no-explicit-any */
import React, { useEffect, useRef, useState } from 'react';
import { Box, Typography } from '@mui/material';
import * as d3 from 'd3';
import { sankey as d3Sankey, sankeyLinkHorizontal } from 'd3-sankey';
import { useSankey, SankeyNodeData, SankeyLinkData } from '../../hooks/useSankey';
import { useSankeyStore } from '../../stores/sankeyStore';

interface SankeyNode extends SankeyNodeData {
  x0?: number;
  x1?: number;
  y0?: number;
  y1?: number;
}

interface SankeyLink extends Omit<SankeyLinkData, 'source' | 'target'> {
  source: SankeyNode | string;
  target: SankeyNode | string;
  width?: number;
  y0?: number;
  y1?: number;
}

export const SankeyDiagram: React.FC = () => {
  const { nodes, links } = useSankey();
  const { labelType } = useSankeyStore();
  const containerRef = useRef<HTMLDivElement>(null);
  const [dimensions, setDimensions] = useState({ width: 800, height: 600 });
  const [hoveredNode, setHoveredNode] = useState<SankeyNode | null>(null);

  // Resize observer
  useEffect(() => {
    if (!containerRef.current) return;
    const resizeObserver = new ResizeObserver(entries => {
      if (entries[0]) {
        const { width, height } = entries[0].contentRect;
        setDimensions({ width: Math.max(width, 400), height: Math.max(height, 400) });
      }
    });
    resizeObserver.observe(containerRef.current);
    return () => resizeObserver.disconnect();
  }, []);

  const { width, height } = dimensions;

  // Compute year bins to determine layers
  const yearBins = Array.from(new Set(nodes.map(n => n.yearBin))).sort((a, b) => a - b);
  
  // Custom alignment: force nodes into layers based on their yearBin
  const timeSeriesAlign = (node: any) => {
    // Return the index of this node's yearBin in the sorted list of all yearBins
    return yearBins.indexOf(node.yearBin);
  };

  // Calculate dynamic width to prevent squishing if there are many years
  // 150px per year bin is a reasonable minimum width per column
  const minRequiredWidth = yearBins.length * 150;
  const dynamicWidth = Math.max(width, minRequiredWidth);

  // D3 Sankey generator
  const sankeyGenerator = d3Sankey<SankeyNode, SankeyLink>()
    .nodeId((d: any) => d.id)
    .nodeWidth(20)
    .nodePadding(15)
    .extent([[1, 20], [dynamicWidth - 1, height - 20]])
    .nodeAlign(timeSeriesAlign);

  let graph: { nodes: SankeyNode[], links: SankeyLink[] } | null = null;

  try {
    if (nodes.length > 0 && links.length > 0) {
      // D3 sankey mutates objects, pass deep copies
      const nodesCopy = nodes.map(n => ({ ...n }));
      const linksCopy = links.map(l => ({ ...l }));

      // --- DUMMY NODES TRICK TO BYPASS LAYER CLAMPING ---
      // d3-sankey clamps assigned layers to the max topological depth of the graph.
      // If the real graph's max depth is 10, all nodes are clamped to max 10 columns.
      // To prevent this, we add a dummy chain of length `yearBins.length`.
      for (let i = 0; i < yearBins.length; i++) {
        nodesCopy.push({
          id: `dummy-${i}`,
          name: `dummy`,
          yearBin: yearBins[i],
          value: 1e-6,
          works: [],
        } as any);
        if (i > 0) {
          linksCopy.push({
            source: `dummy-${i - 1}`,
            target: `dummy-${i}`,
            value: 1e-6,
          } as any);
        }
      }

      graph = sankeyGenerator({ nodes: nodesCopy as any, links: linksCopy as any });

      // Remove dummy nodes and links after layout calculation
      graph.nodes = graph.nodes.filter(n => !n.id.toString().startsWith('dummy-'));
      graph.links = graph.links.filter(l => {
        const sourceId = typeof l.source === 'object' ? (l.source as any).id : l.source;
        const targetId = typeof l.target === 'object' ? (l.target as any).id : l.target;
        return !sourceId.toString().startsWith('dummy-') && !targetId.toString().startsWith('dummy-');
      });
    }
  } catch (err: unknown) {
    console.error("Sankey layout error (possibly circular links):", err);
  }

  const colorScale = d3.scaleOrdinal(d3.schemeCategory10);

  return (
    <Box ref={containerRef} sx={{ width: '100%', height: '100%', minHeight: 600, position: 'relative', bgcolor: 'background.paper', borderRadius: 2, border: '1px solid rgba(148, 163, 184, 0.12)', overflowX: 'auto' }}>
      {(!graph || graph.nodes.length === 0) ? (
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%' }}>
          <Typography color="text.secondary">表示できるデータ（年代を跨ぐ引用リンク）がありません。</Typography>
        </Box>
      ) : (
        <svg width={dynamicWidth} height={height} style={{ display: 'block', minWidth: '100%' }}>
          <defs>
            <pattern id="survey-pattern" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <rect width="8" height="8" fill="transparent" />
              <line x1="0" y1="0" x2="0" y2="8" stroke="rgba(255, 255, 255, 0.5)" strokeWidth="4" />
            </pattern>
          </defs>
          <g>
            {/* Draw Links */}
            {graph.links.map((link: any, i) => {
              const isHovered = hoveredNode && (link.source.id === hoveredNode.id || link.target.id === hoveredNode.id);
              const opacity = hoveredNode ? (isHovered ? 0.6 : 0.1) : 0.3;
              
              return (
                <path
                  key={i}
                  d={sankeyLinkHorizontal()(link) as string}
                  fill="none"
                  stroke={isHovered ? '#6366f1' : '#94a3b8'}
                  strokeWidth={Math.max(1, link.width || 1)}
                  opacity={opacity}
                  style={{ transition: 'opacity 0.2s, stroke 0.2s' }}
                >
                  <title>{`${link.source.name} → ${link.target.name}\n${link.value} citations`}</title>
                </path>
              );
            })}

            {/* Draw Nodes */}
            {graph.nodes.map((node: any, i) => {
              const nodeColor = colorScale(node.name);
              const isHovered = hoveredNode && hoveredNode.id === node.id;
              
              return (
                <g 
                  key={i} 
                  transform={`translate(${node.x0},${node.y0})`}
                  onMouseEnter={() => setHoveredNode(node)}
                  onMouseLeave={() => setHoveredNode(null)}
                  style={{ cursor: 'pointer' }}
                >
                  <rect
                    width={Math.max(1, node.x1 - node.x0)}
                    height={Math.max(1, node.y1 - node.y0)}
                    fill={nodeColor}
                    opacity={isHovered ? 1 : 0.85}
                    rx={2}
                    ry={2}
                  >
                    <title>{`${node.name} (${node.yearBin})\nTotal: ${node.value} works\nOriginal: ${node.originalCount || 0}, Survey: ${node.surveyCount || 0}`}</title>
                  </rect>
                  
                  {/* Overlay for Survey proportion */}
                  {(node.surveyCount > 0 && node.value > 0) && (
                    <rect
                      x={0}
                      y={Math.max(1, node.y1 - node.y0) - (node.surveyCount / node.value) * Math.max(1, node.y1 - node.y0)}
                      width={Math.max(1, node.x1 - node.x0)}
                      height={(node.surveyCount / node.value) * Math.max(1, node.y1 - node.y0)}
                      fill="url(#survey-pattern)"
                      opacity={isHovered ? 1 : 0.85}
                      style={{ pointerEvents: 'none' }}
                      rx={2}
                      ry={2}
                    />
                  )}
                  
                  {/* Label */}
                  {node.y1 - node.y0 > 10 && (
                    <text
                      x={node.x0 < width / 2 ? (node.x1 - node.x0) + 6 : -6}
                      y={(node.y1 - node.y0) / 2}
                      dy="0.35em"
                      textAnchor={node.x0 < width / 2 ? "start" : "end"}
                      fill="#f8fafc"
                      fontSize={11}
                      fontWeight={600}
                      fontFamily="Outfit, sans-serif"
                      style={{ pointerEvents: 'none', textShadow: '0 1px 3px rgba(0,0,0,0.8)' }}
                    >
                      {node.name}
                    </text>
                  )}
                  {/* Subtitle / Year text */}
                  <text
                      x={node.x0 < width / 2 ? (node.x1 - node.x0) + 6 : -6}
                      y={(node.y1 - node.y0) / 2 + 14}
                      dy="0.35em"
                      textAnchor={node.x0 < width / 2 ? "start" : "end"}
                      fill="#94a3b8"
                      fontSize={10}
                      fontFamily="Outfit, sans-serif"
                      style={{ pointerEvents: 'none' }}
                    >
                      {labelType === 'llm_hierarchy' ? (node.yearBin === 1 ? 'Domain' : node.yearBin === 2 ? 'Task' : node.yearBin === 3 ? 'Method' : node.yearBin) : node.yearBin}
                    </text>
                </g>
              );
            })}
          </g>
        </svg>
      )}
    </Box>
  );
};
