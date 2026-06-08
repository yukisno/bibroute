import React, { useEffect } from 'react';
import { Box, Typography, Grid, Stack, Alert } from '@mui/material';
import { NetworkGraph } from '../components/graph/NetworkGraph';
import { GraphControls } from '../components/graph/GraphControls';
import { NodeDetail } from '../components/graph/NodeDetail';
import { useSettingsStore } from '../stores/settingsStore';
import { useProjectStore } from '../stores/projectStore';

export const NetworkPage: React.FC = () => {
  const { activeProjectId } = useSettingsStore();
  const { works, edges, loadProjectData } = useProjectStore();

  useEffect(() => {
    if (activeProjectId) {
      loadProjectData(activeProjectId);
    }
  }, [activeProjectId, loadProjectData]);

  if (!activeProjectId) {
    return (
      <Box sx={{ p: 4 }}>
        <Alert severity="info">プロジェクトが選択されていません。上部のメニューからプロジェクトを選択してください。</Alert>
      </Box>
    );
  }

  if (works.length === 0) {
    return (
      <Box sx={{ p: 4 }}>
        <Alert severity="info">
          文献データがありません。プロジェクトページでBibTeXをインポートするか、収集を実行してください。
        </Alert>
      </Box>
    );
  }

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', height: '100%', minHeight: 'calc(100vh - 140px)' }}>
      <Box sx={{ mb: 2, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <Typography variant="h5" sx={{ fontWeight: 800, fontFamily: 'Outfit, sans-serif' }}>
          引用ネットワーク 
          <Typography component="span" sx={{ ml: 2, color: 'text.secondary', fontSize: '1rem', fontWeight: 600 }}>
            全 {works.length} 文献 / {edges.length} リンク
          </Typography>
        </Typography>
      </Box>

      <Grid container spacing={2} sx={{ flexGrow: 1, minHeight: 0 }}>
        {/* Left Column: Controls (xs=12, md=3) */}
        <Grid size={{ xs: 12, md: 3 }} sx={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
          <Stack spacing={2} sx={{ height: '100%' }}>
            <Box sx={{ flexShrink: 0 }}>
              <GraphControls />
            </Box>
            <Box sx={{ flexGrow: 1, minHeight: 0 }}>
              <NodeDetail />
            </Box>
          </Stack>
        </Grid>

        {/* Right Column: Canvas (xs=12, md=9) */}
        <Grid size={{ xs: 12, md: 9 }} sx={{ height: '100%' }}>
          <NetworkGraph />
        </Grid>
      </Grid>
    </Box>
  );
};
