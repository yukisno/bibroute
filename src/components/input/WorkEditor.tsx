/* eslint-disable react-hooks/set-state-in-effect */
// src/components/input/WorkEditor.tsx
import React, { useState, useEffect } from 'react';
import Dialog from '@mui/material/Dialog';
import DialogTitle from '@mui/material/DialogTitle';
import DialogContent from '@mui/material/DialogContent';
import DialogActions from '@mui/material/DialogActions';
import Button from '@mui/material/Button';
import Stack from '@mui/material/Stack';
import MuiTextField from '@mui/material/TextField';
import { Work } from '../../models/Work';
import { useSettingsStore } from '../../stores/settingsStore';
import { useProjectStore } from '../../stores/projectStore';

interface WorkEditorProps {
  work: Work;
  open: boolean;
  onClose: () => void;
}

export const WorkEditor: React.FC<WorkEditorProps> = ({ work, open, onClose }) => {
  const { activeProjectId } = useSettingsStore();
  const { updateWork } = useProjectStore();

  const [title, setTitle] = useState('');
  const [authorsText, setAuthorsText] = useState('');
  const [year, setYear] = useState<number>(new Date().getFullYear());
  const [sourceName, setSourceName] = useState('');
  const [doi, setDoi] = useState('');

  useEffect(() => {
    if (work) {
      setTitle(work.userModifiedTitle || work.title);
      
      // Format authors list for simple editing
      const initialAuthors = work.userModifiedAuthors || 
        (work.authors ? work.authors.map(a => a.author.displayName).join(', ') : '');
      setAuthorsText(initialAuthors);
      
      setYear(work.publicationYear);
      setSourceName(work.sourceName || '');
      setDoi(work.doi || '');
    }
  }, [work]);

  const handleSave = async () => {
    if (!activeProjectId || !work) return;

    await updateWork(activeProjectId, work.id, {
      userModifiedTitle: title.trim() !== work.title ? title.trim() : undefined,
      userModifiedAuthors: authorsText.trim() !== (work.authors ? work.authors.map(a => a.author.displayName).join(', ') : '') ? authorsText.trim() : undefined,
      publicationYear: year,
      sourceName: sourceName.trim() || undefined,
      doi: doi.trim() || undefined,
    });

    onClose();
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle sx={{ fontWeight: 700 }}>文献メタデータの編集</DialogTitle>
      <DialogContent>
        <Stack spacing={3} sx={{ mt: 1 }}>
          <MuiTextField
            label="タイトル"
            variant="outlined"
            fullWidth
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />

          <MuiTextField
            label="著者 (カンマ区切り)"
            variant="outlined"
            fullWidth
            value={authorsText}
            onChange={(e) => setAuthorsText(e.target.value)}
            helperText="例: John Smith, Jane Doe"
          />

          <Stack direction="row" spacing={2}>
            <MuiTextField
              label="出版年"
              variant="outlined"
              type="number"
              value={year}
              onChange={(e) => setYear(parseInt(e.target.value, 10) || new Date().getFullYear())}
              sx={{ flexGrow: 1 }}
            />

            <MuiTextField
              label="DOI"
              variant="outlined"
              value={doi}
              onChange={(e) => setDoi(e.target.value)}
              sx={{ flexGrow: 2 }}
            />
          </Stack>

          <MuiTextField
            label="掲載誌 / 会議名 (Source)"
            variant="outlined"
            fullWidth
            value={sourceName}
            onChange={(e) => setSourceName(e.target.value)}
          />
        </Stack>
      </DialogContent>
      <DialogActions sx={{ p: 2 }}>
        <Button onClick={onClose} color="inherit">
          キャンセル
        </Button>
        <Button onClick={handleSave} variant="contained" color="primary">
          保存
        </Button>
      </DialogActions>
    </Dialog>
  );
};
