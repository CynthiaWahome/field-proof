import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import LandingPage from './LandingPage';

describe('LandingPage', () => {
  it('renders the landing page with key value propositions', () => {
    render(
      <MemoryRouter>
        <LandingPage />
      </MemoryRouter>
    );

    // Check for main title
    expect(screen.getByText(/Immutable/i)).toBeInTheDocument();
    expect(screen.getByText(/Proof-of-Work/i)).toBeInTheDocument();

    // Check for CTA buttons
    expect(screen.getByText(/Initialize Platform/i)).toBeInTheDocument();
    expect(screen.getAllByText(/Get Started/i)[0]).toBeInTheDocument();

    // Check for trust pillars
    expect(screen.getByText(/GPS Integrity/i)).toBeInTheDocument();
    expect(screen.getByText(/Fraud Detection/i)).toBeInTheDocument();
    expect(screen.getByText(/Instant Audits/i)).toBeInTheDocument();
  });

  it('contains navigation links', () => {
    render(
      <MemoryRouter>
        <LandingPage />
      </MemoryRouter>
    );

    expect(screen.getByText(/Sign In/i)).toBeInTheDocument();
    expect(screen.getAllByText(/Field-Proof/i)[0]).toBeInTheDocument();
  });
});
