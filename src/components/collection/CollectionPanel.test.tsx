/* eslint-disable @typescript-eslint/no-explicit-any, @typescript-eslint/no-unused-vars */
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { CollectionPanel } from './CollectionPanel';
import { useSettingsStore } from '../../stores/settingsStore';
import { useProjectStore } from '../../stores/projectStore';
import { vi, describe, it, expect, beforeEach } from 'vitest';

// Mock stores
vi.mock('../../stores/settingsStore');
vi.mock('../../stores/projectStore');

class MockWorker {
  onmessage: any;
  postMessage = vi.fn((_data) => {
    // Simulate immediate successful start message
    if (this.onmessage) {
      setTimeout(() => {
        this.onmessage({ data: { status: 'running', currentDepth: 1, processedCount: 1, totalCount: 10, message: 'Processing' } });
      }, 10);
    }
  });
  terminate = vi.fn();
}

describe('CollectionPanel Component', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    (useSettingsStore as unknown as any).mockReturnValue({ activeProjectId: 'test-project-1' });
    (useProjectStore as unknown as any).mockReturnValue({ loadProjectData: vi.fn() });
    
    // Setup Mock Worker globally
    (global as any).Worker = MockWorker;

    // Setup dummy localStorage
    const store: Record<string, string> = {
      'openalex_email': 'test@example.com'
    };
    const mockLocalStorage = {
      getItem: (key: string) => store[key] || null,
      setItem: (key: string, value: string) => { store[key] = value; },
    };
    Object.defineProperty(window, 'localStorage', { value: mockLocalStorage });
  });

  it('renders correctly and allows starting collection', async () => {
    render(<CollectionPanel />);

    expect(screen.getByText('再帰的引用収集')).toBeInTheDocument();
    
    const maxDepthInput = screen.getByLabelText(/収集の深さ/i);
    expect(maxDepthInput).toHaveValue(1);

    const maxWidthInput = screen.getByLabelText(/最大幅/i);
    expect(maxWidthInput).toHaveValue(100);

    const startButton = screen.getByRole('button', { name: '収集開始' });
    expect(startButton).toBeInTheDocument();

    // Click start
    fireEvent.click(startButton);

    // Button should change to "中断"
    await waitFor(() => {
      expect(screen.getByRole('button', { name: '中断' })).toBeInTheDocument();
    });

    // Progress bar and status should appear
    await waitFor(() => {
      expect(screen.getByText(/Processing/)).toBeInTheDocument();
      expect(screen.getByText('1 / 10')).toBeInTheDocument();
    });
  });

  it('shows error if email is missing', async () => {
    // Clear email
    Object.defineProperty(window, 'localStorage', { 
      value: { getItem: () => null }
    });

    render(<CollectionPanel />);
    
    const startButton = screen.getByRole('button', { name: '収集開始' });
    fireEvent.click(startButton);

    await waitFor(() => {
      expect(screen.getByText(/OpenAlexのメールアドレスが設定されていません/)).toBeInTheDocument();
    });
  });
});
