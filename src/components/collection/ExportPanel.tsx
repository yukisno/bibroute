/* eslint-disable @typescript-eslint/no-explicit-any */
import React, { useRef } from 'react';
import { Card, CardContent, Typography, Button, Box, Divider } from '@mui/material';
import DownloadIcon from '@mui/icons-material/Download';
import UploadFileIcon from '@mui/icons-material/UploadFile';
import { useProjectStore } from '../../stores/projectStore';
import { useSettingsStore } from '../../stores/settingsStore';
import { exportToBibtex } from '../../services/bibtex/exporter';

export const ExportPanel: React.FC = () => {
  const { activeProjectId } = useSettingsStore();
  const { works, edges, importProjectDataFromJson } = useProjectStore();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleExportBibtex = () => {
    if (works.length === 0) return;

    const bibtexData = exportToBibtex(works);
    
    // Create a blob and trigger download
    const blob = new Blob([bibtexData], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `bibroute_export_${new Date().toISOString().split('T')[0]}.bib`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleExportJson = () => {
    if (works.length === 0) return;

    const exportData = {
      works,
      edges,
      exportedAt: new Date().toISOString()
    };
    const jsonStr = JSON.stringify(exportData, null, 2);
    
    const blob = new Blob([jsonStr], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `bibroute_project_${new Date().toISOString().split('T')[0]}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleImportJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || e.target.files.length === 0) return;
    const file = e.target.files[0];
    if (!activeProjectId) return;

    const confirmed = window.confirm(
      '現在のプロジェクトの文献と引用リンクはすべて削除され、JSONファイルの内容で上書きされます。\nよろしいですか？'
    );
    if (!confirmed) {
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    try {
      const text = await file.text();
      const res = await importProjectDataFromJson(activeProjectId, text);
      if (!res.success) {
        alert('インポートに失敗しました: ' + res.errors.join(', '));
      } else {
        alert('プロジェクトを復元しました。');
      }
    } catch (err: any) {
      alert('ファイルの読み込みに失敗しました: ' + err.message);
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  return (
    <Card sx={{ border: '1px solid rgba(148, 163, 184, 0.12)', height: '100%' }}>
      <CardContent sx={{ p: 3 }}>
        <Typography variant="h6" sx={{ fontWeight: 700, mb: 2 }}>
          データエクスポート
        </Typography>
        <Typography variant="body2" sx={{ color: 'text.secondary', mb: 3 }}>
          収集された文献情報をダウンロードします。BibTeX形式は外部ツールへのインポートに、JSON形式はLLM分析結果や引用ネットワークを含むプロジェクト全体のバックアップ・復元に使用できます。
        </Typography>

        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
          <Box>
            <Typography variant="subtitle2" sx={{ mb: 1, fontWeight: 700 }}>BibTeX 連携</Typography>
            <Button
              variant="outlined"
              color="primary"
              startIcon={<DownloadIcon />}
              onClick={handleExportBibtex}
              disabled={works.length === 0}
            >
              BibTeX 形式でダウンロード ({works.length} 件)
            </Button>
          </Box>

          <Divider />

          <Box>
            <Typography variant="subtitle2" sx={{ mb: 1, fontWeight: 700 }}>プロジェクト バックアップ (完全版)</Typography>
            <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap' }}>
              <Button
                variant="contained"
                color="primary"
                startIcon={<DownloadIcon />}
                onClick={handleExportJson}
                disabled={works.length === 0}
              >
                JSON バックアップをダウンロード
              </Button>
              
              <input
                type="file"
                accept=".json"
                style={{ display: 'none' }}
                ref={fileInputRef}
                onChange={handleImportJson}
              />
              <Button
                variant="outlined"
                color="secondary"
                startIcon={<UploadFileIcon />}
                onClick={() => fileInputRef.current?.click()}
                disabled={!activeProjectId}
              >
                JSON から復元 (上書き)
              </Button>
            </Box>
          </Box>
        </Box>
      </CardContent>
    </Card>
  );
};
