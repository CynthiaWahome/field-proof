import { describe, it, expect, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import LandingPage from '@/pages/LandingPage';

describe('LandingPage', () => {
  it('renders the landing page with key value propositions', () => {
    render(
      <MemoryRouter>
        <LandingPage />
      </MemoryRouter>
    );

    // Check for main badge - new design has audience toggle
    expect(screen.getByText(/Free for Field Workers/i)).toBeInTheDocument();

    // Check for CTA buttons
    expect(screen.getByText(/Get Started →/i)).toBeInTheDocument();

    // Check for audience toggle
    expect(screen.getByText(/I'm a Field Worker/i)).toBeInTheDocument();
    expect(screen.getByText(/I'm a Manager \/ Org/i)).toBeInTheDocument();
  });

  it('contains navigation links', () => {
    render(
      <MemoryRouter>
        <LandingPage />
      </MemoryRouter>
    );

    expect(screen.getByText(/Sign In/i)).toBeInTheDocument();
    // By alt text, not by text: the header and footer render the brand SVG
    // rather than a styled <span>, so a getByText match would find body copy
    // elsewhere on the page and keep passing if the logo disappeared.
    //
    // Queried per landmark rather than page-wide. Each Wordmark renders a
    // light/dark pair, so a page-wide count of two is satisfied by either
    // location alone and would not notice the other being removed.
    expect(
      within(screen.getByRole('navigation')).getAllByAltText('FieldProof').length
    ).toBeGreaterThan(0);
    expect(
      within(screen.getByRole('contentinfo')).getAllByAltText('FieldProof').length
    ).toBeGreaterThan(0);
  });
});
