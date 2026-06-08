// src/components/layout/Sidebar.tsx
import React from 'react';
import Drawer from '@mui/material/Drawer';
import Toolbar from '@mui/material/Toolbar';
import List from '@mui/material/List';
import ListItemButton from '@mui/material/ListItemButton';
import ListItemIcon from '@mui/material/ListItemIcon';
import ListItemText from '@mui/material/ListItemText';
import Box from '@mui/material/Box';
import LibraryBooksIcon from '@mui/icons-material/LibraryBooks';
import HubIcon from '@mui/icons-material/Hub';
import AccountTreeIcon from '@mui/icons-material/AccountTree';
import SettingsIcon from '@mui/icons-material/Settings';
import Typography from '@mui/material/Typography';
import { useSettingsStore } from '../../stores/settingsStore';
import type { ActivePage } from '../../stores/settingsStore';

const drawerWidth = 240;

export const Sidebar: React.FC = () => {
  const { activePage, setActivePage, activeProjectId } = useSettingsStore();

  const menuItems = [
    {
      id: 'project' as ActivePage,
      label: '文献リスト & 収集',
      icon: <LibraryBooksIcon />,
      disabled: false,
    },
    {
      id: 'network' as ActivePage,
      label: '引用ネットワーク',
      icon: <HubIcon />,
      disabled: !activeProjectId, // Disable if no project is active
    },
    {
      id: 'sankey' as ActivePage,
      label: '時系列 Sankey',
      icon: <AccountTreeIcon />,
      disabled: !activeProjectId,
    },
    {
      id: 'settings' as ActivePage,
      label: 'システム設定',
      icon: <SettingsIcon />,
      disabled: false,
    },
  ];

  return (
    <Drawer
      variant="permanent"
      sx={{
        width: drawerWidth,
        flexShrink: 0,
        [`& .MuiDrawer-paper`]: {
          width: drawerWidth,
          boxSizing: 'border-box',
        },
      }}
    >
      <Toolbar /> {/* Spacer below Header */}
      <Box sx={{ overflow: 'auto', mt: 2 }}>
        <List>
          {menuItems.map((item) => {
            const isSelected = activePage === item.id;
            
            return (
              <ListItemButton
                key={item.id}
                selected={isSelected}
                disabled={item.disabled}
                onClick={() => setActivePage(item.id)}
                sx={{
                  mx: 1.5,
                  my: 0.5,
                  borderRadius: 2,
                  py: 1.2,
                  color: isSelected ? 'primary.main' : 'text.secondary',
                  backgroundColor: isSelected ? 'rgba(129, 140, 248, 0.08)' : 'transparent',
                  '&.Mui-selected:hover': {
                    backgroundColor: 'rgba(129, 140, 248, 0.12)',
                  },
                  '&:hover': {
                    color: item.disabled ? 'text.disabled' : 'text.primary',
                    backgroundColor: 'rgba(148, 163, 184, 0.05)',
                  },
                  transition: 'all 0.2s ease',
                }}
              >
                <ListItemIcon
                  sx={{
                    color: isSelected ? 'primary.main' : 'text.secondary',
                    minWidth: 40,
                  }}
                >
                  {item.icon}
                </ListItemIcon>
                <ListItemText
                  primary={
                    <Typography
                      variant="body2"
                      sx={{
                        fontWeight: isSelected ? 600 : 500,
                        fontSize: '0.925rem',
                      }}
                    >
                      {item.label}
                    </Typography>
                  }
                />
              </ListItemButton>
            );
          })}
        </List>
      </Box>
    </Drawer>
  );
};
