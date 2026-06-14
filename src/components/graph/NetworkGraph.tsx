/* eslint-disable @typescript-eslint/no-explicit-any */
import React from 'react';
import { Box, CircularProgress, Chip, Stack } from '@mui/material';
import { useCytoscape } from '../../hooks/useCytoscape';

export const NetworkGraph: React.FC = () => {
  const { containerRef, isRendering, filteredNodeCount, filteredEdgeCount, qualityTier } = useCytoscape();

  const tierLabel = qualityTier === 'high' ? '高品質' : qualityTier === 'medium' ? '中品質' : '低品質 (簡略化)';
  const tierColor = qualityTier === 'high' ? 'success' : qualityTier === 'medium' ? 'warning' : 'error';

  return (
    <Box sx={{ position: 'relative', width: '100%', height: '100%', minHeight: '600px', bgcolor: '#020617', borderRadius: 2, overflow: 'hidden', border: '1px solid rgba(148, 163, 184, 0.1)' }}>
      {/* Cytoscape Container */}
      <Box ref={containerRef} sx={{ width: '100%', height: '100%', position: 'absolute', top: 0, left: 0 }} />

      {/* Stats overlay */}
      <Box sx={{
        position: 'absolute',
        bottom: 12,
        left: 12,
        display: 'flex',
        gap: 1,
        alignItems: 'center',
      }}>
        <Stack direction="row" spacing={0.5}>
          <Chip
            size="small"
            label={`${filteredNodeCount} nodes`}
            sx={{ 
              bgcolor: 'rgba(15, 23, 42, 0.85)', color: '#f8fafc', fontSize: '0.7rem', height: 22,
              backdropFilter: 'blur(4px)', border: '1px solid rgba(148, 163, 184, 0.2)',
            }}
          />
          <Chip
            size="small"
            label={`${filteredEdgeCount} edges`}
            sx={{ 
              bgcolor: 'rgba(15, 23, 42, 0.85)', color: '#f8fafc', fontSize: '0.7rem', height: 22,
              backdropFilter: 'blur(4px)', border: '1px solid rgba(148, 163, 184, 0.2)',
            }}
          />
          <Chip
            size="small"
            label={tierLabel}
            color={tierColor as any}
            variant="outlined"
            sx={{ fontSize: '0.7rem', height: 22 }}
          />
        </Stack>
      </Box>

      {/* Loading Overlay */}
      {isRendering && (
        <Box sx={{ 
          position: 'absolute', 
          top: 16, 
          right: 16, 
          display: 'flex', 
          alignItems: 'center', 
          gap: 1.5,
          bgcolor: 'rgba(15, 23, 42, 0.8)',
          px: 2,
          py: 1,
          borderRadius: 2,
          backdropFilter: 'blur(4px)',
          border: '1px solid rgba(148, 163, 184, 0.2)'
        }}>
          <CircularProgress size={16} />
          <Box sx={{ color: '#f8fafc', fontSize: '0.875rem', fontWeight: 600 }}>レイアウト計算中...</Box>
        </Box>
      )}
    </Box>
  );
};
