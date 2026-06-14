/* eslint-disable react-hooks/set-state-in-effect, react-hooks/exhaustive-deps */
// src/components/layout/Header.tsx
import React, { useEffect, useState } from 'react';
import AppBar from '@mui/material/AppBar';
import Toolbar from '@mui/material/Toolbar';
import Typography from '@mui/material/Typography';
import Select from '@mui/material/Select';
import MenuItem from '@mui/material/MenuItem';
import Button from '@mui/material/Button';
import Box from '@mui/material/Box';
import AddIcon from '@mui/icons-material/Add';
import MenuBookIcon from '@mui/icons-material/MenuBook';
import KeyIcon from '@mui/icons-material/Key';
import Dialog from '@mui/material/Dialog';
import DialogTitle from '@mui/material/DialogTitle';
import DialogContent from '@mui/material/DialogContent';
import DialogActions from '@mui/material/DialogActions';
import TextField from '@mui/material/TextField';
import { useSettingsStore } from '../../stores/settingsStore';
import { db } from '../../db/db';
import type { Project } from '../../db/db';

export const Header: React.FC = () => {
  const { activeProjectId, setActiveProjectId, openAlexApiKey } = useSettingsStore();
  const [projects, setProjects] = useState<Project[]>([]);
  const [newProjectOpen, setNewProjectOpen] = useState(false);
  const [newProjectName, setNewProjectName] = useState('');

  // Load projects from database
  const loadProjects = async () => {
    const list = await db.projects.toArray();
    setProjects(list);
    
    // Auto-select first project if none is active
    if (list.length > 0 && !activeProjectId) {
      setActiveProjectId(list[0].id);
    }
  };

  useEffect(() => {
    loadProjects();
  }, [activeProjectId]);

  const handleCreateProject = async () => {
    if (!newProjectName.trim()) return;

    const newId = `project_${Date.now()}`;
    const newProj: Project = {
      id: newId,
      name: newProjectName.trim(),
      createdAt: Date.now(),
      updatedAt: Date.now(),
      bibtexInput: '',
    };

    await db.projects.add(newProj);
    await loadProjects();
    setActiveProjectId(newId);
    
    setNewProjectName('');
    setNewProjectOpen(false);
  };

  return (
    <AppBar position="fixed" sx={{ zIndex: (theme) => theme.zIndex.drawer + 1 }}>
      <Toolbar sx={{ justifyContent: 'space-between', px: 2 }}>
        {/* Brand / Logo */}
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
          <MenuBookIcon sx={{ color: 'secondary.main', fontSize: 28 }} />
          <Typography
            variant="h5"
            noWrap
            sx={{
              fontFamily: 'Outfit, sans-serif',
              fontWeight: 800,
              background: 'linear-gradient(135deg, #ffffff 0%, #a5b4fc 100%)',
              WebkitBackgroundClip: 'text',
              WebkitTextFillColor: 'transparent',
              letterSpacing: '-0.02em',
            }}
          >
            Bibroute
          </Typography>
        </Box>

        {/* Project Selector & Management */}
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <Typography variant="body2" sx={{ color: 'text.secondary' }}>
              プロジェクト:
            </Typography>
            <Select
              size="small"
              value={activeProjectId || ''}
              onChange={(e) => setActiveProjectId(e.target.value)}
              sx={{
                minWidth: 180,
                backgroundColor: 'background.default',
                borderRadius: 2,
                '.MuiOutlinedInput-notchedOutline': {
                  borderColor: 'rgba(148, 163, 184, 0.2)',
                },
              }}
              displayEmpty
            >
              {projects.length === 0 ? (
                <MenuItem value="" disabled>プロジェクトがありません</MenuItem>
              ) : (
                projects.map((p) => (
                  <MenuItem key={p.id} value={p.id}>{p.name}</MenuItem>
                ))
              )}
            </Select>
            <Button
              variant="outlined"
              size="small"
              onClick={() => setNewProjectOpen(true)}
              startIcon={<AddIcon />}
              sx={{
                borderRadius: 2,
                borderColor: 'rgba(148, 163, 184, 0.2)',
                color: 'text.primary',
                '&:hover': {
                  borderColor: 'primary.main',
                }
              }}
            >
              新規
            </Button>
          </Box>

          {/* Key Status Indicators */}
          <Box sx={{ display: 'flex', gap: 1, ml: 2 }}>
            <Box
              sx={{
                display: 'flex',
                alignItems: 'center',
                gap: 0.5,
                px: 1,
                py: 0.5,
                borderRadius: 1.5,
                backgroundColor: openAlexApiKey ? 'rgba(45, 212, 191, 0.1)' : 'rgba(148, 163, 184, 0.05)',
                border: '1px solid',
                borderColor: openAlexApiKey ? 'rgba(45, 212, 191, 0.2)' : 'rgba(148, 163, 184, 0.1)',
              }}
            >
              <KeyIcon sx={{ fontSize: 14, color: openAlexApiKey ? 'secondary.main' : 'text.secondary' }} />
              <Typography variant="caption" sx={{ color: openAlexApiKey ? 'secondary.main' : 'text.secondary', fontWeight: 600 }}>
                OpenAlex API
              </Typography>
            </Box>
          </Box>
        </Box>
      </Toolbar>

      {/* New Project Dialog */}
      <Dialog open={newProjectOpen} onClose={() => setNewProjectOpen(false)}>
        <DialogTitle sx={{ fontWeight: 700 }}>新規プロジェクトの作成</DialogTitle>
        <DialogContent>
          <TextField
            autoFocus
            margin="dense"
            label="プロジェクト名"
            type="text"
            fullWidth
            variant="outlined"
            value={newProjectName}
            onChange={(e) => setNewProjectName(e.target.value)}
            sx={{ mt: 1 }}
          />
        </DialogContent>
        <DialogActions sx={{ p: 2 }}>
          <Button onClick={() => setNewProjectOpen(false)} color="inherit">
            キャンセル
          </Button>
          <Button onClick={handleCreateProject} variant="contained" color="primary">
            作成
          </Button>
        </DialogActions>
      </Dialog>
    </AppBar>
  );
};
