import type { ReactNode } from 'react';
import { StatisticsTransitionProvider } from '@/features/statistics/season-transition-context';

export default function StatistiekenLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <StatisticsTransitionProvider>{children}</StatisticsTransitionProvider>
  );
}
