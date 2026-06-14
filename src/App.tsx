// src/App.tsx
import React, { useEffect } from 'react';
import { ThemeProvider } from '@mui/material/styles';
import { theme } from './theme/theme';
import { AppShell } from './components/layout/AppShell';
import { useSettingsStore } from './stores/settingsStore';
import { ProjectPage } from './pages/ProjectPage';
import { NetworkPage } from './pages/NetworkPage';
import { SankeyPage } from './pages/SankeyPage';
import { SettingsPage } from './pages/SettingsPage';
import { icoreRegistry } from './services/metrics/icoreLoader';

const App: React.FC = () => {
  const { activePage } = useSettingsStore();

  // Load ICORE conference registry when the application mounts
  useEffect(() => {
    const loadIcore = async () => {
      try {
        await icoreRegistry.loadFromUrl();
        console.log('ICORE conference registry loaded successfully.');
      } catch (err: unknown) {
        console.error('Failed to load ICORE conference registry:', err);
      }
    };
    loadIcore();
  }, []);

  // Simple router based on state store
  const renderPage = () => {
    switch (activePage) {
      case 'project':
        return <ProjectPage />;
      case 'network':
        return <NetworkPage />;
      case 'sankey':
        return <SankeyPage />;
      case 'settings':
        return <SettingsPage />;
      default:
        return <ProjectPage />;
    }
  };

  return (
    <ThemeProvider theme={theme}>
      <AppShell>
        {renderPage()}
      </AppShell>
    </ThemeProvider>
  );
};

export default App;
