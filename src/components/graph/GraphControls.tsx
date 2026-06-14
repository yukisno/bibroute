/* eslint-disable @typescript-eslint/no-explicit-any */
import React from 'react';
import { 
  Card, CardContent, Typography, FormControl, InputLabel, Select, 
  MenuItem, Stack, Slider, Box, Divider, ToggleButtonGroup, ToggleButton,
  TextField
} from '@mui/material';
import { useGraphStore, CitationPercentile } from '../../stores/graphStore';
import { useProjectStore } from '../../stores/projectStore';

const PERCENTILE_OPTIONS: { value: CitationPercentile; label: string }[] = [
  { value: 100, label: '全件' },
  { value: 80,  label: '上位 80%' },
  { value: 50,  label: '上位 50%' },
  { value: 30,  label: '上位 30%' },
  { value: 10,  label: '上位 10%' },
  { value: 5,   label: '上位 5%' },
];

export const GraphControls: React.FC = () => {
  const { 
    layoutName, setLayoutName, 
    nodeSizeMetric, setNodeSizeMetric,
    depthRange, setDepthRange,
    citationPercentile, setCitationPercentile,
    yearRange, setYearRange,
  } = useGraphStore();

  const { works } = useProjectStore();

  // Compute available depth range from actual data
  const maxDepth = React.useMemo(
    () => Math.max(...works.map(w => w.collectionDepth || 0), 0),
    [works],
  );

  // Generate depth marks
  const depthMarks = React.useMemo(() => {
    const marks = [];
    for (let i = 0; i <= maxDepth; i++) {
      marks.push({ value: i, label: `${i}` });
    }
    return marks;
  }, [maxDepth]);

  // Compute year bounds from data
  const { dataMinYear, dataMaxYear } = React.useMemo(() => {
    const years = works.map(w => w.publicationYear).filter((y): y is number => !!y && y > 0);
    if (years.length === 0) return { dataMinYear: 2000, dataMaxYear: 2025 };
    return { dataMinYear: Math.min(...years), dataMaxYear: Math.max(...years) };
  }, [works]);

  // Clamp displayed year range to data bounds
  const effectiveYearRange: [number, number] = [
    Math.max(yearRange[0], dataMinYear),
    Math.min(yearRange[1], dataMaxYear),
  ];

  return (
    <Card sx={{ border: '1px solid rgba(148, 163, 184, 0.12)', height: '100%' }}>
      <CardContent sx={{ p: 3 }}>
        <Typography variant="h6" sx={{ fontWeight: 700, mb: 3 }}>
          表示設定
        </Typography>

        <Stack spacing={3}>
          {/* Layout selector */}
          <FormControl fullWidth size="small">
            <InputLabel id="layout-select-label">レイアウト</InputLabel>
            <Select
              labelId="layout-select-label"
              value={layoutName}
              label="レイアウト"
              onChange={(e) => setLayoutName(e.target.value as any)}
            >
              <MenuItem value="fcose">fCoSE (力学モデル)</MenuItem>
              <MenuItem value="timeline">公開年順 (Timeline)</MenuItem>
              <MenuItem value="concentric">同心円 (Concentric)</MenuItem>
              <MenuItem value="grid">グリッド (Grid)</MenuItem>
              <MenuItem value="circle">円形 (Circle)</MenuItem>
            </Select>
          </FormControl>

          {/* Node size metric */}
          <FormControl fullWidth size="small">
            <InputLabel id="node-size-select-label">ノードサイズ</InputLabel>
            <Select
              labelId="node-size-select-label"
              value={nodeSizeMetric}
              label="ノードサイズ"
              onChange={(e) => setNodeSizeMetric(e.target.value as any)}
            >
              <MenuItem value="citedByCount">被引用数 (Citation Count)</MenuItem>
              <MenuItem value="uniform">均一 (Uniform)</MenuItem>
            </Select>
          </FormControl>

          <Divider />

          {/* ── Filters ── */}
          <Typography variant="subtitle2" sx={{ fontWeight: 700, color: 'text.secondary' }}>
            フィルタ
          </Typography>

          {/* Depth range filter */}
          {maxDepth > 0 && (
            <Box>
              <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 600, mb: 1, display: 'block' }}>
                表示 Depth 範囲
              </Typography>
              <Box sx={{ px: 1 }}>
                <Slider
                  value={[Math.min(depthRange[0], maxDepth), Math.min(depthRange[1], maxDepth)]}
                  onChange={(_, newValue) => setDepthRange(newValue as [number, number])}
                  min={0}
                  max={maxDepth}
                  step={1}
                  marks={depthMarks}
                  valueLabelDisplay="auto"
                  size="small"
                  sx={{ '& .MuiSlider-markLabel': { fontSize: '0.7rem' } }}
                />
              </Box>
            </Box>
          )}

          {/* Citation percentile filter */}
          <Box>
            <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 600, mb: 1.5, display: 'block' }}>
              被引用数フィルタ
            </Typography>
            <ToggleButtonGroup
              value={citationPercentile}
              exclusive
              onChange={(_, newValue) => {
                if (newValue !== null) setCitationPercentile(newValue as CitationPercentile);
              }}
              size="small"
              sx={{
                display: 'flex',
                flexWrap: 'wrap',
                gap: 0.5,
                '& .MuiToggleButton-root': {
                  fontSize: '0.7rem',
                  py: 0.5,
                  px: 1,
                  borderRadius: '6px !important',
                  border: '1px solid rgba(148, 163, 184, 0.2) !important',
                  textTransform: 'none',
                  fontWeight: 600,
                  '&.Mui-selected': {
                    bgcolor: 'primary.main',
                    color: 'primary.contrastText',
                    '&:hover': { bgcolor: 'primary.dark' },
                  },
                },
              }}
            >
              {PERCENTILE_OPTIONS.map(opt => (
                <ToggleButton key={opt.value} value={opt.value}>
                  {opt.label}
                </ToggleButton>
              ))}
            </ToggleButtonGroup>
          </Box>

          {/* Year range filter */}
          <Box>
            <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 600, mb: 1.5, display: 'block' }}>
              公開年フィルタ ({dataMinYear}–{dataMaxYear})
            </Typography>
            <Box sx={{ display: 'flex', gap: 1.5, alignItems: 'center' }}>
              <TextField
                label="After"
                type="number"
                size="small"
                value={effectiveYearRange[0]}
                onChange={(e) => {
                  const v = parseInt(e.target.value) || dataMinYear;
                  setYearRange([v, yearRange[1]]);
                }}
                slotProps={{ htmlInput: { min: dataMinYear, max: dataMaxYear } }}
                sx={{ width: 100, '& input': { fontSize: '0.8rem' } }}
              />
              <Typography variant="caption" sx={{ color: 'text.secondary' }}>–</Typography>
              <TextField
                label="Before"
                type="number"
                size="small"
                value={effectiveYearRange[1]}
                onChange={(e) => {
                  const v = parseInt(e.target.value) || dataMaxYear;
                  setYearRange([yearRange[0], v]);
                }}
                slotProps={{ htmlInput: { min: dataMinYear, max: dataMaxYear } }}
                sx={{ width: 100, '& input': { fontSize: '0.8rem' } }}
              />
            </Box>
          </Box>
        </Stack>
      </CardContent>
    </Card>
  );
};
