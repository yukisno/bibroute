// src/pages/ProjectPage.tsx
import React, { useEffect } from 'react';
import Typography from '@mui/material/Typography';
import Grid from '@mui/material/Grid';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import InfoIcon from '@mui/icons-material/Info';
import ListAltIcon from '@mui/icons-material/ListAlt';
import HelpIcon from '@mui/icons-material/Help';
import { useSettingsStore } from '../stores/settingsStore';
import { useProjectStore } from '../stores/projectStore';
import { BibtexInput } from '../components/input/BibtexInput';
import { WorkList } from '../components/input/WorkList';
import { CollectionPanel } from '../components/collection/CollectionPanel';
import { ExportPanel } from '../components/collection/ExportPanel';

export const ProjectPage: React.FC = () => {
  const { activeProjectId } = useSettingsStore();
  const { works, edges, loadProjectData } = useProjectStore();

  // Load project data when activeProjectId changes
  useEffect(() => {
    if (activeProjectId) {
      loadProjectData(activeProjectId);
    }
  }, [activeProjectId, loadProjectData]);

  const seedCount = works.filter(w => w.isSeed).length;
  const collectedCount = works.length - seedCount;

  return (
    <Box>
      <Box sx={{ mb: 4 }}>
        <Typography
          variant="h4"
          sx={{
            fontWeight: 800,
            fontFamily: 'Outfit, sans-serif',
            background: 'linear-gradient(135deg, #ffffff 0%, #a5b4fc 100%)',
            WebkitBackgroundClip: 'text',
            WebkitTextFillColor: 'transparent',
            mb: 1
          }}
        >
          文献リスト & 収集
        </Typography>
        <Typography variant="body1" sx={{ color: 'text.secondary' }}>
          分析を行いたい論文のBibTeXを入力して開始します。OpenAlex APIを用いて引用ネットワークを再帰的に収集します。
        </Typography>
      </Box>

      {activeProjectId ? (
        <>
          <Grid container spacing={3}>
            {/* Input Form Column */}
            <Grid size={{ xs: 12, md: 7 }}>
              <Stack spacing={3}>
                <BibtexInput />
                <CollectionPanel />
                <ExportPanel />
              </Stack>
            </Grid>

            {/* Project Stats and Guide Column */}
            <Grid size={{ xs: 12, md: 5 }}>
              <Stack spacing={3} sx={{ height: '100%' }}>
                {/* Stats Card */}
                <Card sx={{ border: '1px solid rgba(148, 163, 184, 0.12)', flexGrow: 1 }}>
                  <CardContent sx={{ p: 3 }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 3.5 }}>
                      <InfoIcon sx={{ color: 'secondary.main' }} />
                      <Typography variant="h6" sx={{ fontWeight: 700 }}>
                        プロジェクトステータス
                      </Typography>
                    </Box>

                    <Grid container spacing={2}>
                      <Grid size={{ xs: 6 }}>
                        <Box sx={{ p: 2, bgcolor: 'background.default', borderRadius: 2, textAlign: 'center' }}>
                          <Typography variant="h4" sx={{ fontWeight: 800, color: 'primary.main', fontFamily: 'Outfit, sans-serif' }}>
                            {seedCount}
                          </Typography>
                          <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 600 }}>
                            シード文献数 (Seed)
                          </Typography>
                        </Box>
                      </Grid>

                      <Grid size={{ xs: 6 }}>
                        <Box sx={{ p: 2, bgcolor: 'background.default', borderRadius: 2, textAlign: 'center' }}>
                          <Typography variant="h4" sx={{ fontWeight: 800, color: 'secondary.main', fontFamily: 'Outfit, sans-serif' }}>
                            {collectedCount}
                          </Typography>
                          <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 600 }}>
                            収集文献数 (Collected)
                          </Typography>
                        </Box>
                      </Grid>

                      <Grid size={{ xs: 6 }}>
                        <Box sx={{ p: 2, bgcolor: 'background.default', borderRadius: 2, textAlign: 'center', mt: 1 }}>
                          <Typography variant="h4" sx={{ fontWeight: 800, color: '#f8fafc', fontFamily: 'Outfit, sans-serif' }}>
                            {works.length}
                          </Typography>
                          <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 600 }}>
                            総文献数
                          </Typography>
                        </Box>
                      </Grid>

                      <Grid size={{ xs: 6 }}>
                        <Box sx={{ p: 2, bgcolor: 'background.default', borderRadius: 2, textAlign: 'center', mt: 1 }}>
                          <Typography variant="h4" sx={{ fontWeight: 800, color: '#a5b4fc', fontFamily: 'Outfit, sans-serif' }}>
                            {edges.length}
                          </Typography>
                          <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 600 }}>
                            引用リンク数 (Edges)
                          </Typography>
                        </Box>
                      </Grid>
                    </Grid>
                  </CardContent>
                </Card>

                {/* Quick Guide Card */}
                <Card sx={{ border: '1px solid rgba(148, 163, 184, 0.12)' }}>
                  <CardContent sx={{ p: 3 }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
                      <HelpIcon sx={{ color: 'primary.light' }} />
                      <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
                        次のステップ
                      </Typography>
                    </Box>

                    <Stack spacing={2} sx={{ pl: 1 }}>
                      <Box sx={{ display: 'flex', gap: 1.5 }}>
                        <Typography variant="body2" sx={{ fontWeight: 700, color: 'primary.main' }}>1.</Typography>
                        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                          BibTeX テキストを入力し、「インポート実行」をクリックします。
                        </Typography>
                      </Box>
                      <Box sx={{ display: 'flex', gap: 1.5 }}>
                        <Typography variant="body2" sx={{ fontWeight: 700, color: 'primary.main' }}>2.</Typography>
                        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                          「文献収集パネル」(Phase 2で実装予定) が現れるので、収集範囲（前後世代、幅制限）を設定して「収集」を開始します。
                        </Typography>
                      </Box>
                      <Box sx={{ display: 'flex', gap: 1.5 }}>
                        <Typography variant="body2" sx={{ fontWeight: 700, color: 'primary.main' }}>3.</Typography>
                        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                          収集完了後、サイドバーの「引用ネットワーク」や「時系列 Sankey」でデータを視覚的に分析します。
                        </Typography>
                      </Box>
                    </Stack>
                  </CardContent>
                </Card>
              </Stack>
            </Grid>
          </Grid>

          {/* List Table */}
          <WorkList />
        </>
      ) : (
        <Card sx={{ border: '1px dashed rgba(148, 163, 184, 0.2)', py: 6, textAlign: 'center' }}>
          <CardContent>
            <ListAltIcon sx={{ fontSize: 60, color: 'text.secondary', mb: 2 }} />
            <Typography variant="h6" sx={{ fontWeight: 700, mb: 1 }}>
              プロジェクトが選択されていません
            </Typography>
            <Typography variant="body2" sx={{ color: 'text.secondary', mb: 3 }}>
              ヘッダーの「プロジェクト」プルダウンからプロジェクトを選択するか、「新規」ボタンから新しく作成してください。
            </Typography>
          </CardContent>
        </Card>
      )}
    </Box>
  );
};
