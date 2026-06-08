// src/components/layout/AppShell.tsx
import React from 'react';
import Box from '@mui/material/Box';
import CssBaseline from '@mui/material/CssBaseline';
import Toolbar from '@mui/material/Toolbar';
import { Header } from './Header';
import { Sidebar } from './Sidebar';

interface AppShellProps {
  children: React.ReactNode;
}

export const AppShell: React.FC<AppShellProps> = ({ children }) => {
  return (
    <Box sx={{ display: 'flex', minHeight: '100vh', bgcolor: 'background.default' }}>
      <CssBaseline />
      
      {/* Top Header */}
      <Header />

      {/* Side Navigation Drawer */}
      <Sidebar />

      {/* Main Content Area */}
      <Box
        component="main"
        sx={{
          flexGrow: 1,
          p: 3,
          width: { sm: `calc(100% - 240px)` }, // Keep consistent with Sidebar width
          display: 'flex',
          flexDirection: 'column',
          minWidth: 0,
        }}
      >
        <Toolbar /> {/* Top padding matching Header height */}
        <Box sx={{ flexGrow: 1, mt: 1 }}>
          {children}
        </Box>
      </Box>
    </Box>
  );
};
