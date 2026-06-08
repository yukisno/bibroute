import React from 'react';
import { Card, CardContent, Typography, Box, Divider, Chip } from '@mui/material';
import { useGraphStore } from '../../stores/graphStore';
import { useProjectStore } from '../../stores/projectStore';

export const NodeDetail: React.FC = () => {
  const { selectedNodeId } = useGraphStore();
  const { works } = useProjectStore();

  const selectedWork = React.useMemo(() => {
    if (!selectedNodeId) return null;
    return works.find(w => w.id === selectedNodeId) || null;
  }, [selectedNodeId, works]);

  if (!selectedNodeId || !selectedWork) {
    return (
      <Card sx={{ border: '1px solid rgba(148, 163, 184, 0.12)', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <CardContent sx={{ textAlign: 'center', color: 'text.secondary' }}>
          <Typography variant="body1">
            グラフ上のノードをクリックすると詳細が表示されます
          </Typography>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card sx={{ border: '1px solid rgba(148, 163, 184, 0.12)', height: '100%', overflowY: 'auto' }}>
      <CardContent sx={{ p: 3 }}>
        <Typography variant="subtitle2" color="primary" sx={{ mb: 1, fontWeight: 700 }}>
          {selectedWork.publicationYear} • {selectedWork.type}
        </Typography>
        
        <Typography variant="h6" sx={{ fontWeight: 800, mb: 2, lineHeight: 1.3 }}>
          {selectedWork.title}
        </Typography>

        <Typography variant="body2" sx={{ color: 'text.secondary', mb: 2 }}>
          {selectedWork.authors?.map(a => a.author.displayName).join(', ')}
        </Typography>

        <Box sx={{ mb: 3, display: 'flex', gap: 1, flexWrap: 'wrap' }}>
          {selectedWork.isSeed && (
            <Chip label="Seed" size="small" color="secondary" />
          )}
          <Chip label={`Depth: ${selectedWork.collectionDepth}`} size="small" variant="outlined" />
          <Chip label={`Cited By: ${selectedWork.citedByCount || 0}`} size="small" variant="outlined" />
        </Box>

        {selectedWork.sourceName && (
          <Box sx={{ mb: 3 }}>
            <Typography variant="caption" sx={{ color: 'text.disabled', fontWeight: 600, display: 'block', mb: 0.5 }}>VENUE</Typography>
            <Typography variant="body2">{selectedWork.sourceName}</Typography>
          </Box>
        )}

        <Divider sx={{ my: 3 }} />

        <Box sx={{ mb: 3 }}>
          <Typography variant="caption" sx={{ color: 'text.disabled', fontWeight: 600, display: 'block', mb: 1 }}>ABSTRACT</Typography>
          <Typography variant="body2" sx={{ color: 'text.secondary', lineHeight: 1.6, maxHeight: '200px', overflowY: 'auto', pr: 1 }}>
            {selectedWork.abstract || '抄録がありません'}
          </Typography>
        </Box>
        
        {selectedWork.keywords && selectedWork.keywords.length > 0 && (
          <Box>
             <Typography variant="caption" sx={{ color: 'text.disabled', fontWeight: 600, display: 'block', mb: 1 }}>KEYWORDS</Typography>
             <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5 }}>
                {selectedWork.keywords.slice(0, 10).map((kw, i) => (
                  <Chip key={i} label={kw} size="small" sx={{ fontSize: '0.7rem', height: 20 }} />
                ))}
             </Box>
          </Box>
        )}
      </CardContent>
    </Card>
  );
};
