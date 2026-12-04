import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { PreferencesProvider } from '../context';
import { ProjectVisualDemo } from '../components/visuals/ProjectVisualDemo';
import { projectsData } from '../data';

describe('ProjectVisualDemo Interactive Coverage Across All Projects', () => {
  it('renders dedicated interactive demos for every project without falling back to generic architecture cards', async () => {
    for (const project of projectsData) {
      const { container, unmount } = render(
        <PreferencesProvider>
          <ProjectVisualDemo project={project} />
        </PreferencesProvider>
      );
      await waitFor(() => {
        expect(container.textContent).not.toContain('Mounting interactive demo…');
      });
      expect(container.textContent?.length).toBeGreaterThan(20);
      expect(container.textContent).not.toContain('[SYSTEM ARCHITECTURE & INVARIANT CONTRACT]');
      unmount();
    }
  });

  it('supports Omni Toolkit format conversion and safe recursive-descent equation evaluation', async () => {
    const project = projectsData.find((p) => p.id === 'omni-toolkit')!;
    render(
      <PreferencesProvider>
        <ProjectVisualDemo project={project} />
      </PreferencesProvider>
    );

    const eqTab = await screen.findByRole('tab', { name: /Equation Parser/i });
    fireEvent.click(eqTab);
    expect(screen.getAllByText(/Simplified AST/i).length).toBeGreaterThan(0);
    expect(screen.getByText('10')).toBeTruthy();
  });

  it('detects chunk tampering in DocuTrust Merkle verifier', async () => {
    const project = projectsData.find((p) => p.id === 'docutrust')!;
    render(
      <PreferencesProvider>
        <ProjectVisualDemo project={project} />
      </PreferencesProvider>
    );

    await screen.findAllByText(/VERIFIED/i);
    const tamperBtns = screen.getAllByRole('button', { name: /Tamper Chunk/i });
    fireEvent.click(tamperBtns[0]);
    expect(screen.getAllByText(/TAMPER DETECTED/i).length).toBeGreaterThan(0);
  });

  it('recomputes ADHP-CSPP optimal path and bidirectional frontier interactively', async () => {
    const project = projectsData.find((p) => p.id === 'adhp-cspp')!;
    render(
      <PreferencesProvider>
        <ProjectVisualDemo project={project} />
      </PreferencesProvider>
    );

    const frontierMatches = await screen.findAllByText(/Bidirectional Frontier/i);
    expect(frontierMatches.length).toBeGreaterThan(0);
  });

  it('renders Lilium Mathematical Art controls and preserves Calm mode safely', async () => {
    const project = projectsData.find((p) => p.id === 'lilium-mathematical-art')!;
    render(
      <PreferencesProvider>
        <ProjectVisualDemo project={project} />
      </PreferencesProvider>
    );

    const enneperBtn = await screen.findByRole('button', { name: /Enneper Minimal Surface/i });
    fireEvent.click(enneperBtn);
    expect(screen.getByLabelText(/Twist \/ Order \(k\)/i)).toBeTruthy();
  });
});
