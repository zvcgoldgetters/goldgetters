import type { ReactNode } from 'react';
import { BodyText } from './typography';

export function LoadingStatus({ children }: { children: ReactNode }) {
  return (
    <BodyText size="base" tone="muted" role="status">
      {children}
    </BodyText>
  );
}
