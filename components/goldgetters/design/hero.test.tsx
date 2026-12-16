import { readFileSync } from 'node:fs';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { GoldgettersHero } from './hero';

describe('GoldgettersHero motion', () => {
  it('renders animated gold beams and disables their motion for reduced-motion users', () => {
    const { container } = render(
      <GoldgettersHero
        eyebrow="Club"
        titleTemplate="Welkom"
        ctaLabel="Ontdek de club"
        ctaHref="/club"
      />,
    );
    const beams = container.querySelectorAll(
      '.hero-glow-motion[class*="beam-sway"]',
    );

    expect(beams).toHaveLength(2);
    expect(beams[0]?.getAttribute('class')).toContain(
      'bg-[image:var(--brand-hero-beam-left)]',
    );
    expect(beams[1]?.getAttribute('class')).toContain(
      'bg-[image:var(--brand-hero-beam-right)]',
    );
    expect(beams[0]?.getAttribute('class')).toContain('w-[34rem]');
    expect(beams[1]?.getAttribute('class')).toContain('w-[34rem]');

    const css = readFileSync('app/(frontend)/globals.css', 'utf8');
    expect(css).toContain('rgb(244 197 104 / 0.3)');
    expect(css).toContain('rgb(253 218 146 / 0.22)');
    expect(css).toContain('rgb(161 114 43 / 0.28)');
    expect(css).toContain('rgb(255 214 126 / 0.18)');
    expect(css).toMatch(/radial-gradient\(\s*circle at top left/);
    expect(css).toMatch(/radial-gradient\(\s*circle at 72% 18%/);
    expect(css).toContain(
      'linear-gradient(135deg, #060606 0%, #0e0d0a 48%, #040404 100%)',
    );
    expect(css).toContain('transform: rotate(14deg) translateY(1.25rem)');
    expect(css).toMatch(
      /@media\s*\(prefers-reduced-motion:\s*reduce\)[\s\S]*?\.hero-glow-motion\s*\{\s*animation:\s*none\s*!important;/,
    );
  });
});
