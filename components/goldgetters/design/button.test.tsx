import { readFileSync } from 'node:fs';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { GoldgettersButton } from './button';

const css = readFileSync('app/(frontend)/globals.css', 'utf8');
const heroSource = readFileSync(
  'components/goldgetters/design/hero.tsx',
  'utf8',
);
const stageSource = readFileSync(
  'components/goldgetters/layout/stage.tsx',
  'utf8',
);
const contactPage = readFileSync('app/(frontend)/contact/page.tsx', 'utf8');
const contactIntro = readFileSync(
  'components/goldgetters/sections/contact-intro.tsx',
  'utf8',
);
const headerSource = readFileSync(
  'components/goldgetters/design/header-nav.tsx',
  'utf8',
);
const headerComponent = readFileSync(
  'components/goldgetters/site/header.tsx',
  'utf8',
);
const typographySource = readFileSync(
  'components/goldgetters/design/typography.tsx',
  'utf8',
);
const MAX_CHANNEL_VALUE = 255;
const SRGB_THRESHOLD = 0.04045;
const SRGB_LINEAR_DIVISOR = 12.92;
const SRGB_OFFSET = 0.055;
const SRGB_SCALE = 1.055;
const RED_LUMINANCE_WEIGHT = 0.2126;
const GREEN_LUMINANCE_WEIGHT = 0.7152;
const BLUE_LUMINANCE_WEIGHT = 0.0722;
const LUMINANCE_OFFSET = 0.05;
const REQUIRED_CONTRAST = 4.5;
const COLOR_SAMPLES_PER_SEGMENT = 100;

function parseHexColor(hex: string): [number, number, number] {
  return [
    parseInt(hex.slice(1, 3), 16),
    parseInt(hex.slice(3, 5), 16),
    parseInt(hex.slice(5, 7), 16),
  ];
}

function relativeLuminance(hex: string) {
  const [red, green, blue] = parseHexColor(hex).map(
    (channel) => channel / MAX_CHANNEL_VALUE,
  );
  const linearize = (channel: number) =>
    channel <= SRGB_THRESHOLD
      ? channel / SRGB_LINEAR_DIVISOR
      : ((channel + SRGB_OFFSET) / SRGB_SCALE) ** 2.4;

  return (
    RED_LUMINANCE_WEIGHT * linearize(red) +
    GREEN_LUMINANCE_WEIGHT * linearize(green) +
    BLUE_LUMINANCE_WEIGHT * linearize(blue)
  );
}

function contrastRatio(foreground: string, background: string) {
  const foregroundLuminance = relativeLuminance(foreground);
  const backgroundLuminance = relativeLuminance(background);
  const lighter = Math.max(foregroundLuminance, backgroundLuminance);
  const darker = Math.min(foregroundLuminance, backgroundLuminance);

  return (lighter + LUMINANCE_OFFSET) / (darker + LUMINANCE_OFFSET);
}

function interpolateColor(start: string, end: string, progress: number) {
  const startChannels = parseHexColor(start);
  const endChannels = parseHexColor(end);
  const channels = startChannels.map((channel, index) => {
    const endChannel = endChannels[index];

    return Math.round(channel + (endChannel - channel) * progress)
      .toString(16)
      .padStart(2, '0');
  });

  return `#${channels.join('')}`;
}

describe('GoldgettersButton accessibility', () => {
  it('keeps at least 4.5:1 text contrast across both theme gradients', () => {
    const themeBlocks = [
      css.match(/:root\s*\{([\s\S]*?)\n\}/)?.[1],
      css.match(/\.dark\s*\{([\s\S]*?)\n\}/)?.[1],
    ];

    themeBlocks.forEach((theme) => {
      expect(theme).toBeDefined();
      if (!theme) {
        return;
      }

      const foreground = theme.match(
        /--brand-button-foreground:\s*(#[\da-f]{6})/i,
      )?.[1];
      const gradient = theme.match(
        /--brand-gradient:\s*repeating-linear-gradient\(\s*to right,([\s\S]*?)\);/,
      )?.[1];
      const stops = gradient?.match(/#[\da-f]{6}/gi);

      expect(foreground).toBeDefined();
      expect(stops?.length).toBeGreaterThan(1);
      if (!foreground || !stops) {
        return;
      }

      stops.slice(1).forEach((end, index) => {
        const start = stops[index];
        if (!start) {
          return;
        }

        Array.from({ length: COLOR_SAMPLES_PER_SEGMENT + 1 }, (_, sample) =>
          interpolateColor(start, end, sample / COLOR_SAMPLES_PER_SEGMENT),
        ).forEach((color) => {
          expect(contrastRatio(foreground, color)).toBeGreaterThanOrEqual(
            REQUIRED_CONTRAST,
          );
        });
      });
    });
  });

  it('keeps animated gold text readable on surfaces in both themes', () => {
    const themes = [
      {
        block: css.match(/:root\s*\{([\s\S]*?)\n\}/)?.[1],
        surfaces: ['#ffffff', '#fffbfb', '#f4f0ef'],
      },
      {
        block: css.match(/\.dark\s*\{([\s\S]*?)\n\}/)?.[1],
        surfaces: ['#121212', '#181715', '#22201d'],
      },
    ];

    themes.forEach(({ block, surfaces }) => {
      expect(block).toBeDefined();
      if (!block) {
        return;
      }

      const gradient = block.match(
        /--brand-text-gradient:\s*(?:repeating-linear-gradient\(\s*to right,([\s\S]*?)\)|var\(--brand-gradient\))/,
      )?.[1];
      const stops = gradient?.match(/#[\da-f]{6}/gi);
      const buttonGradient = block.match(
        /--brand-gradient:\s*repeating-linear-gradient\(\s*to right,([\s\S]*?)\);/,
      )?.[1];
      const buttonStops = buttonGradient?.match(/#[\da-f]{6}/gi);
      const textStops = stops ?? buttonStops;

      expect(textStops?.length).toBeGreaterThan(1);
      if (!textStops) {
        return;
      }

      textStops.slice(1).forEach((end, index) => {
        const start = textStops[index];
        if (!start) {
          return;
        }

        Array.from({ length: COLOR_SAMPLES_PER_SEGMENT + 1 }, (_, sample) =>
          interpolateColor(start, end, sample / COLOR_SAMPLES_PER_SEGMENT),
        ).forEach((color) => {
          surfaces.forEach((surface) => {
            expect(contrastRatio(color, surface)).toBeGreaterThanOrEqual(
              REQUIRED_CONTRAST,
            );
          });
        });
      });
    });
  });

  it('bounds the light hero text gradient against all modeled hero layers', () => {
    const lightTheme = css.match(/:root\s*\{([\s\S]*?)\n\}/)?.[1];
    expect(lightTheme).toBeDefined();
    expect(lightTheme).toContain(
      'repeating-linear-gradient(\n    to right,\n    #493700 0%,\n    #574500 18%,\n    #604900 36%,\n    #574500 54%,\n    #493700 74%,\n    #604900 90%,\n    #493700 100%',
    );

    // Conservative compositing lower bound supplied by review: the hero base,
    // two radial overlays, two blurred beams at opacity-50 and the 20%-opaque
    // grid with 3% black lines are all included in #dfc28b.
    const heroBackground = lightTheme?.match(
      /--brand-hero-background:([\s\S]*?);/,
    )?.[1];
    expect(heroBackground).toContain('#f7f1e4');
    expect(heroBackground).toContain('#efe5d5');
    expect(heroBackground).toContain('#e9ddc8');
    expect(heroBackground).toContain('rgb(208 164 85 / 0.28)');
    expect(heroBackground).toContain('rgb(235 193 110 / 0.22)');
    expect(heroBackground?.match(/radial-gradient\(/g)).toHaveLength(2);
    expect(heroBackground?.match(/linear-gradient\(/g)).toHaveLength(1);
    expect(lightTheme).toContain('rgb(244 197 104 / 0.3)');
    expect(lightTheme).toContain('rgb(253 218 146 / 0.22)');
    expect(lightTheme).toContain(
      'linear-gradient(\n    180deg,\n    rgb(244 197 104 / 0.3),\n    transparent 72%',
    );
    expect(lightTheme).toContain(
      'linear-gradient(\n    180deg,\n    rgb(253 218 146 / 0.22),\n    transparent 78%',
    );
    const heroGrid = lightTheme?.match(/--brand-hero-grid:([\s\S]*?);/)?.[1];
    expect(heroGrid?.match(/rgb\(17 17 17 \/ 0\.03\)/g)).toHaveLength(2);
    expect(heroGrid?.match(/linear-gradient\(/g)).toHaveLength(2);
    expect(heroSource).toContain('bg-[image:var(--brand-hero-background)]');
    expect(heroSource.match(/opacity-50 blur-\[14px\]/g)).toHaveLength(2);
    expect(heroSource).toContain('absolute inset-0 opacity-20');
    expect(heroSource).toContain('[background-image:var(--brand-hero-grid)]');
    expect(heroSource).not.toMatch(/mix-blend|filter|backdrop-filter/);
    expect(heroSource).toContain('text-gold sm:break-normal');

    const textGradient = lightTheme?.match(
      /--brand-text-gradient:\s*repeating-linear-gradient\(\s*to right,([\s\S]*?)\);/,
    )?.[1];
    const stops = textGradient?.match(/#[\da-f]{6}/gi) ?? [];
    expect(stops.length).toBeGreaterThan(1);
    stops.forEach((stop) => {
      const channels = parseHexColor(stop);
      expect(channels[0]).toBeLessThanOrEqual(0x60);
      expect(channels[1]).toBeLessThanOrEqual(0x49);
      expect(channels[2]).toBeLessThanOrEqual(0x00);
      expect(contrastRatio(stop, '#dfc28b')).toBeGreaterThanOrEqual(
        REQUIRED_CONTRAST,
      );
    });
    stops.slice(1).forEach((end, index) => {
      const start = stops[index];
      if (!start) {
        return;
      }
      Array.from({ length: COLOR_SAMPLES_PER_SEGMENT + 1 }, (_, sample) =>
        interpolateColor(start, end, sample / COLOR_SAMPLES_PER_SEGMENT),
      ).forEach((color) => {
        expect(contrastRatio(color, '#dfc28b')).toBeGreaterThanOrEqual(
          REQUIRED_CONTRAST,
        );
      });
    });
    expect(contrastRatio('#604900', '#dfc28b')).toBeGreaterThanOrEqual(4.98);
  });

  it('guards contact stage and sticky header text backgrounds separately', () => {
    const lightTheme = css.match(/:root\s*\{([\s\S]*?)\n\}/)?.[1];
    const darkTheme = css.match(/\.dark\s*\{([\s\S]*?)\n\}/)?.[1];
    expect(contactPage).toContain('GoldgettersStage variant="spotlight"');
    expect(contactIntro).toContain('className="text-gold"');
    expect(stageSource).toContain('spotlight:');
    expect(stageSource).toContain('bg-[image:var(--brand-stage-spotlight)]');
    expect(stageSource).toContain('[background:var(--brand-stage-overlay)]');
    expect(lightTheme).toContain('--brand-stage-overlay: none;');
    expect(lightTheme).toContain('#f4f0ef 100%');
    expect(contrastRatio('#604900', '#f4f0ef')).toBeGreaterThanOrEqual(7.57);
    expect(darkTheme).toContain('--brand-stage-overlay: none;');
    expect(darkTheme).toContain('#22201d 100%');

    expect(typographySource).toContain(
      "const wordmarkVariants = cva('min-w-0 text-gold'",
    );
    expect(headerSource).toContain('bg-[image:var(--brand-header-background)]');
    expect(headerSource).toContain('backdrop-blur-[18px]');
    expect(headerSource).not.toMatch(/opacity-|mix-blend|filter/);
    expect(headerComponent).toContain('<HeaderFrame>');
    expect(headerComponent).not.toMatch(/opacity-|mix-blend|filter/);
    expect(lightTheme).toContain('rgb(255 255 255 / 0.94)');
    expect(lightTheme).toContain('rgb(255 251 251 / 0.88)');
    expect(contrastRatio('#604900', '#e0dcdc')).toBeGreaterThanOrEqual(6.3);
    expect(headerSource).toContain('hidden min-[430px]:block');
  });

  it('disables transitions for reduced-motion users', () => {
    render(<GoldgettersButton>Contact</GoldgettersButton>);

    const button = screen.getByRole('button', { name: 'Contact' });
    const classes = button.className;

    expect(classes).toContain('motion-reduce:transition-none');
    expect(classes).toContain('disabled:opacity-50');
  });

  it('provides a shared photo trigger treatment', () => {
    render(
      <GoldgettersButton tone="photo" aria-label="Open photo">
        Photo
      </GoldgettersButton>,
    );

    const button = screen.getByRole('button', { name: 'Open photo' });
    expect(button.className).toContain('group');
    expect(button.className).toContain('w-full');
    expect(button.className).toContain('h-auto');
    expect(button.className).toContain('p-0');
    expect(button.className).toContain('focus-visible:outline-primary');
  });
});
