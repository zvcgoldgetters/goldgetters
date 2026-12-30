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
const contactIntro = readFileSync('features/contact/contact-intro.tsx', 'utf8');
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
const REQUIRED_FOCUS_CONTRAST = 3;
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

      const isLightTheme = block.includes('--background: #ffffff;');
      if (isLightTheme) {
        expect(block).toContain(
          '--brand-text-gradient: var(--brand-gradient);',
        );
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

  it('uses the metallic brand gradient for light gold text across hero layers', () => {
    const lightTheme = css.match(/:root\s*\{([\s\S]*?)\n\}/)?.[1];
    expect(lightTheme).toBeDefined();
    expect(lightTheme).toContain(
      '--brand-text-gradient: var(--brand-gradient);',
    );
    expect(css).toMatch(
      /\.text-gold\s*\{[\s\S]*?background-image:\s*var\(--brand-gradient\);/,
    );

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
  });

  it('guards contact stage and sticky header text backgrounds separately', () => {
    const lightTheme = css.match(/:root\s*\{([\s\S]*?)\n\}/)?.[1];
    const darkTheme = css.match(/\.dark\s*\{([\s\S]*?)\n\}/)?.[1];
    expect(contactPage).toContain('GoldgettersStage variant="canvas"');
    expect(contactIntro).not.toContain('text-gold');
    expect(stageSource).toContain('canvas:');
    expect(stageSource).toContain('bg-[image:var(--brand-stage-canvas)]');
    expect(lightTheme).toContain(
      '--brand-stage-canvas: linear-gradient(180deg, #ffffff 0%, #fffbfb 100%);',
    );
    expect(contrastRatio('#1c1b1b', '#fffbfb')).toBeGreaterThanOrEqual(
      REQUIRED_CONTRAST,
    );
    expect(darkTheme).toContain(
      '--brand-stage-canvas: linear-gradient(180deg, #121212 0%, #181715 100%);',
    );
    expect(contrastRatio('#f4f0ef', '#181715')).toBeGreaterThanOrEqual(
      REQUIRED_CONTRAST,
    );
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

  it('disables transitions for reduced-motion users across all tones and aligns tokens', () => {
    const tones = [
      'brand',
      'primary',
      'gold',
      'control',
      'secondary',
      'icon',
      'photo',
    ] as const;

    tones.forEach((tone) => {
      const { unmount } = render(
        <GoldgettersButton tone={tone}>{tone}</GoldgettersButton>,
      );

      const button = screen.getByRole('button', { name: tone });
      const classes = button.className;

      expect(classes).toContain('duration-150');
      expect(classes).toContain('ease-state-change');
      expect(classes).toContain('motion-reduce:transition-none');
      expect(classes).not.toContain('-translate-y-px');
      expect(classes).not.toContain('hover:[background-position:');
      expect(classes).not.toContain('transition-[transform,');
      expect(classes).not.toContain('duration-200');

      if (tone === 'primary') {
        expect(classes).toContain(
          'transition-[color,background-color,border-color,opacity]',
        );
        expect(classes).toContain('disabled:opacity-50');
      }

      unmount();
    });

    expect(css).toContain('--default-transition-duration: 150ms;');
    expect(css).toContain('--default-transition-timing-function: ease-out;');
    expect(css).toContain('--ease-state-change: ease-out;');
    expect(css).toContain('--ease-surface-enter: cubic-bezier(0.2, 0, 0, 1);');
    expect(css).toContain('--motion-state-duration: 150ms;');
    expect(css).toContain('--motion-surface-duration: 240ms;');
    expect(css).toContain('--surface-enter-y: -4px;');
    expect(css).toContain('@keyframes surface-enter');
    expect(css).toContain('@utility motion-surface-enter');
    expect(css).toMatch(
      /@media \(prefers-reduced-motion: reduce\)[\s\S]*html\s*\{\s*scroll-behavior:\s*auto;/,
    );
    expect(css).toMatch(
      /@media \(prefers-reduced-motion: reduce\)[\s\S]*transition-duration:\s*0\.01ms !important;/,
    );
    expect(css).toMatch(
      /@media \(prefers-reduced-motion: reduce\)[\s\S]*\.text-gold,[\s\S]*\.progress-gold::-webkit-progress-value,[\s\S]*\.progress-gold::-moz-progress-bar\s*\{\s*animation:\s*none;/,
    );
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

  it('provides an opaque offset focus outline for every button tone', () => {
    const tones = [
      'brand',
      'primary',
      'gold',
      'control',
      'secondary',
      'icon',
      'photo',
    ] as const;

    tones.forEach((tone) => {
      const { unmount } = render(
        <GoldgettersButton tone={tone}>{tone}</GoldgettersButton>,
      );

      const classes = screen.getByRole('button', { name: tone }).className;
      expect(classes).toContain('focus-visible:outline-2');
      expect(classes).toContain('focus-visible:outline-solid');
      expect(classes).toContain('focus-visible:outline-offset-2');
      expect(classes).toContain('focus-visible:outline-primary');
      unmount();
    });
  });

  it('uses opaque focus colors with at least 3:1 contrast in both themes', () => {
    const themes = [
      css.match(/:root\s*\{([\s\S]*?)\n\}/)?.[1],
      css.match(/\.dark\s*\{([\s\S]*?)\n\}/)?.[1],
    ];

    themes.forEach((theme) => {
      expect(theme).toBeDefined();
      if (!theme) {
        return;
      }

      const focusColor = theme.match(/--primary:\s*(#[\da-f]{6})/i)?.[1];
      const surfaceColor = theme.match(/--background:\s*(#[\da-f]{6})/i)?.[1];

      expect(focusColor).toBeDefined();
      expect(surfaceColor).toBeDefined();
      if (!focusColor || !surfaceColor) {
        return;
      }

      expect(contrastRatio(focusColor, surfaceColor)).toBeGreaterThanOrEqual(
        REQUIRED_FOCUS_CONTRAST,
      );
    });
  });

  it('meets 44px mobile touch target sizing across action and icon tones', () => {
    const cases = [
      { tone: 'primary', expected: ['min-h-11', 'h-auto'] },
      { tone: 'gold', expected: ['min-h-11', 'h-auto'] },
      { tone: 'secondary', expected: ['min-h-11', 'h-auto'] },
      { tone: 'control', expected: ['min-h-11', 'h-auto'] },
      { tone: 'icon', expected: ['size-11'] },
    ] as const;

    cases.forEach(({ tone, expected }) => {
      const { unmount } = render(
        <GoldgettersButton tone={tone}>{tone}</GoldgettersButton>,
      );

      const button = screen.getByRole('button', { name: tone });
      expected.forEach((cls) => {
        expect(button.className).toContain(cls);
      });

      unmount();
    });
  });

  it('maintains accessible contrast on gold buttons', () => {
    expect(contrastRatio('#111111', '#d4af37')).toBeGreaterThanOrEqual(4.5);
  });
});
