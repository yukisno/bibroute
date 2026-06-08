import React, { useState, useRef, useEffect } from 'react';
import { 
  Box, Card, CardContent, Typography, TextField, Button, 
  LinearProgress, Stack, Alert, Chip, Divider
} from '@mui/material';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import StopIcon from '@mui/icons-material/Stop';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import WarningAmberIcon from '@mui/icons-material/WarningAmber';
import { useSettingsStore } from '../../stores/settingsStore';
import { useProjectStore } from '../../stores/projectStore';
import { CollectorConfig, CollectionProgress } from '../../services/openalex/collector';

export const CollectionPanel: React.FC = () => {
  const { activeProjectId } = useSettingsStore();
  const { loadProjectData } = useProjectStore();
  
  const [maxDepth, setMaxDepth] = useState(1);
  const [maxWidth, setMaxWidth] = useState(100);
  const [direction, setDirection] = useState<'backward' | 'forward' | 'both'>('backward');
  const [progress, setProgress] = useState<CollectionProgress | null>(null);
  const [error, setError] = useState<string | null>(null);

  const workerRef = useRef<Worker | null>(null);

  useEffect(() => {
    return () => {
      // Cleanup worker on unmount
      if (workerRef.current) {
        workerRef.current.terminate();
      }
    };
  }, []);

  const handleStart = () => {
    if (!activeProjectId) return;
    
    setError(null);
    setProgress({
      status: 'starting',
      currentDepth: 0,
      processedCount: 0,
      totalCount: 0,
      message: 'ワーカーを起動中...',
    });

    const email = localStorage.getItem('openalex_email');
    const apiKey = localStorage.getItem('openalex_api_key');

    if (!email) {
      setError('OpenAlexのメールアドレスが設定されていません。設定画面でPolite Pool用のメールアドレスを登録してください。');
      setProgress(null);
      return;
    }

    const config: CollectorConfig = {
      projectId: activeProjectId,
      maxDepth,
      maxWidth,
      direction,
      email,
      apiKey,
    };

    if (workerRef.current) {
      workerRef.current.terminate();
    }

    // Create a new worker
    const worker = new Worker(new URL('../../workers/collectorWorker.ts', import.meta.url), { type: 'module' });
    workerRef.current = worker;

    worker.onmessage = (e: MessageEvent<CollectionProgress>) => {
      const data = e.data;
      setProgress(data);

      if (data.status === 'completed' || data.status === 'error') {
        // Reload project data to show new works
        loadProjectData(activeProjectId);
        if (data.status === 'error') {
          setError(data.message || '不明なエラーが発生しました');
        }
        worker.terminate();
        workerRef.current = null;
      }
    };

    worker.postMessage(config);
  };

  const handleStop = () => {
    if (workerRef.current) {
      workerRef.current.terminate();
      workerRef.current = null;
      setProgress(prev => prev ? { ...prev, status: 'error', message: '収集がユーザーによって中断されました。' } : null);
      if (activeProjectId) {
        loadProjectData(activeProjectId);
      }
    }
  };

  if (!activeProjectId) return null;

  const isRunning = progress?.status === 'starting' || progress?.status === 'running' || progress?.status === 'resolving';

  return (
    <Card sx={{ border: '1px solid rgba(148, 163, 184, 0.12)', mt: 3 }}>
      <CardContent sx={{ p: 3 }}>
        <Typography variant="h6" sx={{ fontWeight: 700, mb: 3 }}>
          再帰的引用収集
        </Typography>

        <Stack spacing={3}>
          {error && <Alert severity="warning">{error}</Alert>}
          
          <Box sx={{ display: 'flex', gap: 3, flexWrap: 'wrap' }}>
            <TextField
              label="収集の深さ (Max Depth)"
              type="number"
              value={maxDepth}
              onChange={(e) => setMaxDepth(Math.max(1, Math.min(3, parseInt(e.target.value) || 1)))}
              disabled={isRunning}
              slotProps={{
                htmlInput: { min: 1, max: 3 }
              }}
              helperText="1~3の範囲（大きいほど時間がかかります）"
              sx={{ width: 220 }}
            />
            
            <TextField
              label="1階層あたりの最大幅 (Max Width)"
              type="number"
              value={maxWidth}
              onChange={(e) => setMaxWidth(Math.max(10, Math.min(1000, parseInt(e.target.value) || 100)))}
              disabled={isRunning}
              slotProps={{
                htmlInput: { min: 10, max: 1000 }
              }}
              helperText="引用数上位N件を取得（最大1000件）"
              sx={{ width: 260 }}
            />
            
            <TextField
              select
              label="探索方向 (Direction)"
              value={direction}
              onChange={(e) => setDirection(e.target.value as 'backward' | 'forward' | 'both')}
              disabled={isRunning}
              slotProps={{ select: { native: true } }}
              helperText="Backward: 参照, Forward: 被引用"
              sx={{ width: 220 }}
            >
              <option value="backward">Backward (過去の参照文献)</option>
              <option value="forward">Forward (未来の被引用文献)</option>
              <option value="both">Both (双方向)</option>
            </TextField>
          </Box>

          <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
            {!isRunning ? (
              <Button
                variant="contained"
                color="primary"
                startIcon={<PlayArrowIcon />}
                onClick={handleStart}
                size="large"
              >
                収集開始
              </Button>
            ) : (
              <Button
                variant="outlined"
                color="error"
                startIcon={<StopIcon />}
                onClick={handleStop}
                size="large"
              >
                中断
              </Button>
            )}
          </Box>

          {progress && (
            <Box sx={{ mt: 2, p: 2, bgcolor: 'background.default', borderRadius: 2 }}>
              <Typography variant="subtitle2" sx={{ mb: 1, fontWeight: 700 }}>
                ステータス: {progress.message}
              </Typography>
              
              {(progress.status === 'running' || progress.status === 'resolving') && (
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                  <Box sx={{ width: '100%' }}>
                    <LinearProgress 
                      variant={progress.totalCount > 0 ? "determinate" : "indeterminate"} 
                      value={progress.totalCount > 0 ? (progress.processedCount / progress.totalCount) * 100 : 0} 
                      sx={{ height: 8, borderRadius: 4 }}
                    />
                  </Box>
                  {progress.totalCount > 0 && (
                    <Typography variant="body2" sx={{ whiteSpace: 'nowrap', minWidth: 80 }}>
                      {progress.processedCount} / {progress.totalCount}
                    </Typography>
                  )}
                </Box>
              )}

              {/* Completion summary */}
              {progress.status === 'completed' && progress.summary && (
                <Box sx={{ mt: 2 }}>
                  <Divider sx={{ mb: 2 }} />
                  
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
                    <CheckCircleIcon sx={{ color: 'success.main', fontSize: 20 }} />
                    <Typography variant="subtitle2" sx={{ fontWeight: 700, color: 'success.main' }}>
                      収集完了サマリー
                    </Typography>
                  </Box>

                  <Stack spacing={1.5}>
                    {/* Seed resolution results */}
                    <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap', alignItems: 'center' }}>
                      <Typography variant="body2" sx={{ fontWeight: 600, minWidth: 120 }}>
                        シード解決:
                      </Typography>
                      <Chip
                        size="small"
                        label={`${progress.summary.seedResolved} / ${progress.summary.seedTotal} 件成功`}
                        color={progress.summary.seedResolved === progress.summary.seedTotal ? 'success' : 'warning'}
                        variant="outlined"
                      />
                    </Box>

                    {/* Failed seeds */}
                    {progress.summary.seedFailed.length > 0 && (
                      <Box sx={{ pl: 1 }}>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mb: 0.5 }}>
                          <WarningAmberIcon sx={{ color: 'warning.main', fontSize: 16 }} />
                          <Typography variant="caption" sx={{ color: 'warning.main', fontWeight: 600 }}>
                            未解決のシード文献:
                          </Typography>
                        </Box>
                        {progress.summary.seedFailed.map((title, i) => (
                          <Typography 
                            key={i} 
                            variant="caption" 
                            sx={{ color: 'text.secondary', display: 'block', pl: 2, mb: 0.25 }}
                          >
                            • {title.length > 80 ? title.slice(0, 80) + '...' : title}
                          </Typography>
                        ))}
                      </Box>
                    )}

                    {/* Per-depth collection results */}
                    {progress.summary.collectedPerDepth.length > 0 && (
                      <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap', alignItems: 'center' }}>
                        <Typography variant="body2" sx={{ fontWeight: 600, minWidth: 120 }}>
                          階層別収集:
                        </Typography>
                        <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                          {progress.summary.collectedPerDepth.map((count, idx) => (
                            <Chip
                              key={idx}
                              size="small"
                              label={`Depth ${idx + 1}: ${count} 件`}
                              variant="outlined"
                              sx={{ fontFamily: 'monospace' }}
                            />
                          ))}
                        </Box>
                      </Box>
                    )}

                    {/* Totals */}
                    <Box sx={{ display: 'flex', gap: 3, flexWrap: 'wrap', mt: 1, pt: 1, borderTop: '1px solid rgba(148, 163, 184, 0.12)' }}>
                      <Box>
                        <Typography variant="caption" sx={{ color: 'text.secondary' }}>総文献数</Typography>
                        <Typography variant="h6" sx={{ fontWeight: 800, fontFamily: 'Outfit, sans-serif', color: 'primary.main' }}>
                          {progress.summary.totalWorks}
                        </Typography>
                      </Box>
                      <Box>
                        <Typography variant="caption" sx={{ color: 'text.secondary' }}>引用リンク数</Typography>
                        <Typography variant="h6" sx={{ fontWeight: 800, fontFamily: 'Outfit, sans-serif', color: 'secondary.main' }}>
                          {progress.summary.edgesCreated}
                        </Typography>
                      </Box>
                    </Box>
                  </Stack>
                </Box>
              )}

              {/* Error summary */}
              {progress.status === 'error' && progress.summary && progress.summary.seedTotal > 0 && (
                <Box sx={{ mt: 2 }}>
                  <Divider sx={{ mb: 2 }} />
                  <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                    エラー発生時の状態 — シード解決: {progress.summary.seedResolved}/{progress.summary.seedTotal} 件、
                    総文献数: {progress.summary.totalWorks} 件、
                    引用リンク: {progress.summary.edgesCreated} 件
                  </Typography>
                  {progress.summary.seedFailed.length > 0 && (
                    <Box sx={{ mt: 1 }}>
                      <Typography variant="caption" sx={{ color: 'warning.main', fontWeight: 600 }}>
                        未解決のシード:
                      </Typography>
                      {progress.summary.seedFailed.map((title, i) => (
                        <Typography key={i} variant="caption" sx={{ color: 'text.secondary', display: 'block', pl: 1 }}>
                          • {title.length > 80 ? title.slice(0, 80) + '...' : title}
                        </Typography>
                      ))}
                    </Box>
                  )}
                </Box>
              )}
            </Box>
          )}
        </Stack>
      </CardContent>
    </Card>
  );
};
