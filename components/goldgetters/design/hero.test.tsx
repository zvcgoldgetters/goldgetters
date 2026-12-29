import { readFileSync } from 'node:fs';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { GoldgettersHero } from './hero';

describe('GoldgettersHero motion', () => {
  it('renders static gold beams without continuous sway or entrance motion', () => {
    const { container } = render(
      <GoldgettersHero
        eyebrow="Club"
        titleTemplate="Welkom"
        ctaLabel="Ontdek de club"
        ctaHref="/club"
      />,
    );
    const beams = container.querySelectorAll<HTMLElement>(
      'div[aria-hidden="true"]',
    );

    expect(beams).toHaveLength(2);
    expect(beams[0].getAttribute('class')).toContain(
      'bg-[image:var(--brand-hero-beam-left)]',
    );
    expect(beams[1].getAttribute('class')).toContain(
      'bg-[image:var(--brand-hero-beam-right)]',
    );
    expect(beams[0].getAttribute('class')).toContain('w-[34rem]');
    expect(beams[1].getAttribute('class')).toContain('w-[34rem]');
    expect(beams[0].getAttribute('class')).toContain('rotate-[18deg]');
    expect(beams[1].getAttribute('class')).toContain('rotate-[18deg]');
    expect(beams[0].getAttribute('class')).not.toContain('hero-glow-motion');
    expect(beams[1].getAttribute('class')).not.toContain('hero-glow-motion');
    expect(beams[0].getAttribute('class')).not.toContain('beam-sway');
    expect(beams[1].getAttribute('class')).not.toContain('beam-sway');
    expect(container.innerHTML).not.toContain('animate-in');
    expect(container.innerHTML).not.toContain('fade-in-0');
    expect(screen.getByRole('link', { name: 'Ontdek de club' })).toBeTruthy();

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
    expect(css).not.toContain('@keyframes beam-sway');
    expect(css).not.toContain('.hero-glow-motion');
  });

  it('renders optional subtitle and secondary CTA with 44px mobile targets', () => {
    render(
      <GoldgettersHero
        variant="landing"
        eyebrow="Zaalvoetbalclub sinds 2011"
        titleTemplate="ZVC Goldgetters"
        subtitle="Officiële website van ZVC Goldgetters."
        ctaLabel="Bekijk wedstrijden"
        ctaHref="/wedstrijden"
        secondaryCtaLabel="Neem contact op"
        secondaryCtaHref="/contact"
      />,
    );

    expect(
      screen.getByText('Officiële website van ZVC Goldgetters.'),
    ).toBeTruthy();
    const primary = screen.getByRole('link', { name: 'Bekijk wedstrijden' });
    const secondary = screen.getByRole('link', { name: 'Neem contact op' });
    expect(primary.getAttribute('href')).toBe('/wedstrijden');
    expect(primary.className).toContain('min-h-11');
    expect(secondary.getAttribute('href')).toBe('/contact');
    expect(secondary.className).toContain('min-h-11');
  });

  it('renders a decorative club logo watermark and tighter height on the landing hero', () => {
    const { container } = render(
      <GoldgettersHero
        variant="landing"
        eyebrow="Zaalvoetbalclub sinds 2011"
        titleTemplate="ZVC Goldgetters"
        ctaLabel="Bekijk wedstrijden"
        ctaHref="/wedstrijden"
      />,
    );

    const watermark = container.querySelector('img[src*="logo-goldgetters"]');
    expect(watermark).toBeTruthy();
    expect(watermark?.getAttribute('alt')).toBe('');
    const watermarkWrapper = watermark?.closest('div[aria-hidden="true"]');
    expect(watermarkWrapper).toBeTruthy();
    expect(watermark?.parentElement?.className).toContain('w-[16rem]');
    expect(watermark?.parentElement?.className).toContain('lg:w-[20rem]');
    expect(watermark?.className).toContain('opacity-[0.06]');
    expect(watermark?.className).toContain('dark:opacity-[0.1]');
    expect(watermark?.className).toContain('mask-image');
    const stage = container.querySelector('section[data-home-hero]');
    expect(stage?.className).toContain('border-b');
    expect(stage?.className).toContain('border-brand-border');
    expect(stage?.className).toContain('dark:bg-[image:radial-gradient');
    const beams = container.querySelectorAll<HTMLElement>(
      'div[aria-hidden="true"]',
    );
    expect(beams[0].className).toContain('hidden');
    expect(beams[1].className).toContain('hidden');
    expect(container.innerHTML).toContain('dark:before:bg-primary');
    expect(container.innerHTML).toContain('lg:min-h-[24rem]');
  });
});
