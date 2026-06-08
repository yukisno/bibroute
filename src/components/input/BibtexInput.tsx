// src/components/input/BibtexInput.tsx
import React, { useState } from 'react';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Typography from '@mui/material/Typography';
import TextField from '@mui/material/TextField';
import Button from '@mui/material/Button';
import Box from '@mui/material/Box';
import Alert from '@mui/material/Alert';
import Stack from '@mui/material/Stack';
import UploadFileIcon from '@mui/icons-material/UploadFile';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import AutoFixHighIcon from '@mui/icons-material/AutoFixHigh';
import { useSettingsStore } from '../../stores/settingsStore';
import { useProjectStore } from '../../stores/projectStore';

// Sample BibTeX for testing
const SAMPLE_BIBTEX = `@article{smith2020design,
  title = {Design of Browser-First Interactive Visualization Tools},
  author = {Smith, John and Doe, Jane},
  journal = {Journal of Software Engineering},
  year = {2020},
  doi = {10.1145/3318464.3389700}
}

@inproceedings{lee2022paradigm,
  title = {Paradigm Shifts in Large Language Model Applications},
  author = {Lee, Sang and Patel, Amit},
  booktitle = {Proceedings of the Conference on Computational Linguistics},
  year = {2022},
  doi = {10.3115/1073445.1073463}
}`;

export const BibtexInput: React.FC = () => {
  const { activeProjectId } = useSettingsStore();
  const { addSeedWorksFromBibtex, isLoading } = useProjectStore();

  const [bibtexText, setBibtexText] = useState('');
  const [result, setResult] = useState<{ success: boolean; message: string; errors?: string[] } | null>(null);

  const handleImport = async () => {
    if (!activeProjectId) return;
    if (!bibtexText.trim()) {
      setResult({ success: false, message: 'BibTeXを入力してください。' });
      return;
    }

    setResult(null);
    const { successCount, errors } = await addSeedWorksFromBibtex(activeProjectId, bibtexText);

    if (successCount > 0) {
      setResult({
        success: true,
        message: `${successCount} 件の文献をシードとしてインポートしました。`,
        errors: errors.length > 0 ? errors : undefined,
      });
      setBibtexText(''); // Clear input on success
    } else {
      setResult({
        success: false,
        message: 'インポートに失敗しました。',
        errors: errors,
      });
    }
  };

  const handleLoadSample = () => {
    setBibtexText(SAMPLE_BIBTEX);
    setResult(null);
  };

  // Simple file upload handler
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const text = event.target?.result as string;
      if (text) {
        setBibtexText(text);
        setResult(null);
      }
    };
    reader.readAsText(file);
  };

  if (!activeProjectId) {
    return (
      <Alert severity="warning" sx={{ borderRadius: 3 }}>
        インポートを行うには、ヘッダーからプロジェクトを選択または作成してください。
      </Alert>
    );
  }

  return (
    <Card sx={{ border: '1px solid rgba(148, 163, 184, 0.12)' }}>
      <CardContent sx={{ p: 3 }}>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <UploadFileIcon sx={{ color: 'primary.main' }} />
            <Typography variant="h6" sx={{ fontWeight: 700 }}>
              BibTeX インポート
            </Typography>
          </Box>
          <Button
            variant="text"
            size="small"
            color="secondary"
            startIcon={<AutoFixHighIcon />}
            onClick={handleLoadSample}
            sx={{ fontWeight: 600 }}
          >
            サンプルを読込
          </Button>
        </Box>

        <TextField
          multiline
          rows={8}
          fullWidth
          variant="outlined"
          placeholder={`@article{citekey,
  title = {Paper Title},
  author = {Author, A. and Coauthor, B.},
  journal = {Journal Name},
  year = {2024},
  doi = {10.1000/xyz123}
}`}
          value={bibtexText}
          onChange={(e) => setBibtexText(e.target.value)}
          sx={{
            fontFamily: 'Consolas, Monaco, monospace',
            mb: 2,
            '& .MuiInputBase-input': {
              fontFamily: 'Consolas, Monaco, monospace',
              fontSize: '0.875rem',
            },
          }}
        />

        <Stack direction="row" spacing={2} sx={{ justifyContent: 'space-between', alignItems: 'center' }}>
          {/* File Upload Button */}
          <Button
            component="label"
            variant="outlined"
            size="medium"
            startIcon={<UploadFileIcon />}
            sx={{
              borderRadius: 2,
              borderColor: 'rgba(148, 163, 184, 0.2)',
              color: 'text.secondary',
              '&:hover': {
                borderColor: 'primary.main',
                color: 'text.primary',
              },
            }}
          >
            ファイルを選択
            <input
              type="file"
              accept=".bib,.txt,.bibtex"
              hidden
              onChange={handleFileUpload}
            />
          </Button>

          {/* Import Execution Button */}
          <Button
            variant="contained"
            color="primary"
            disabled={isLoading || !bibtexText.trim()}
            onClick={handleImport}
            startIcon={<PlayArrowIcon />}
            sx={{ px: 3, fontWeight: 700 }}
          >
            インポート実行
          </Button>
        </Stack>

        {/* Results / Feedback */}
        {result && (
          <Box sx={{ mt: 3 }}>
            <Alert
              severity={result.success ? 'success' : 'error'}
              sx={{ borderRadius: 3, mb: result.errors ? 2 : 0 }}
            >
              {result.message}
            </Alert>

            {result.errors && result.errors.length > 0 && (
              <Box
                sx={{
                  p: 2,
                  bgcolor: 'rgba(239, 68, 68, 0.05)',
                  border: '1px solid rgba(239, 68, 68, 0.1)',
                  borderRadius: 2,
                  maxHeight: 150,
                  overflowY: 'auto',
                }}
              >
                <Typography variant="subtitle2" color="error" sx={{ fontWeight: 600, mb: 1 }}>
                  パースエラー / 警告:
                </Typography>
                {result.errors.map((err, idx) => (
                  <Typography key={idx} variant="caption" sx={{ color: 'text.secondary', mb: 0.5, display: 'block' }}>
                    • {err}
                  </Typography>
                ))}
              </Box>
            )}
          </Box>
        )}
      </CardContent>
    </Card>
  );
};
