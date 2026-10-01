import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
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
    // rather than a styled <span>, so a getByText match would be body copy
    // elsewhere on the page and would keep passing if the logo disappeared.
    // One in the header, one in the footer, each with a light/dark pair.
    expect(screen.getAllByAltText('FieldProof').length).toBeGreaterThanOrEqual(2);
  });
});
