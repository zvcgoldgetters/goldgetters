import type { Metadata } from 'next';
import { Alata, Radio_Canada_Big, Red_Hat_Mono } from 'next/font/google';
import './globals.css';
import { GoldgettersShell } from '@/components/goldgetters/layout/shell';
import { GoldgettersHeader } from '@/components/goldgetters/site/header';
import { GoldgettersFooter } from '@/components/goldgetters/design/footer';
import { ServiceWorkerRegister } from '@/components/goldgetters/site/service-worker-register';
import { buildDefaultMetadata } from '@/features/seo/metadata';

const sans = Alata({
  variable: '--font-alata',
  subsets: ['latin'],
  weight: '400',
  display: 'swap',
});

const display = Radio_Canada_Big({
  variable: '--font-radio-canada-big',
  subsets: ['latin'],
  weight: ['600', '700'],
  display: 'swap',
});

const mono = Red_Hat_Mono({
  variable: '--font-red-hat-mono',
  subsets: ['latin'],
  weight: '500',
  display: 'swap',
});

export const metadata: Metadata = buildDefaultMetadata();

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="nl-BE" suppressHydrationWarning>
      <head>
        <script
          // Prevent theme flash on first paint
          dangerouslySetInnerHTML={{
            __html: `(() => { try { const ls = localStorage.getItem('theme'); const m = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches; const dark = ls ? ls === 'dark' : m; const root = document.documentElement; dark ? root.classList.add('dark') : root.classList.remove('dark'); } catch (_) {} })();`,
          }}
        />
      </head>
      <body
        className={`${sans.variable} ${display.variable} ${mono.variable} antialiased`}
      >
        <GoldgettersShell>
          <GoldgettersHeader />
          <main>{children}</main>
          <GoldgettersFooter />
          <ServiceWorkerRegister />
        </GoldgettersShell>
      </body>
    </html>
  );
}
