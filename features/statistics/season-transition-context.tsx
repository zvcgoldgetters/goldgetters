'use client';

import { StatusText } from '@/components/goldgetters/design/typography';

import { usePathname } from 'next/navigation';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';

export const LOADING_STATUS_DELAY_MS = 250;

export type PendingSeasonLoading = {
  readonly seasonId: string | null;
  readonly loadingText: string;
};

type ActiveTransition = {
  readonly targetSeasonId: string | null;
  readonly loadingText: string;
  readonly triggerElement: HTMLButtonElement | null;
  readonly restoreFocus: boolean;
  readonly loadingVisible: boolean;
  readonly timerId: ReturnType<typeof setTimeout> | null;
};

type StatisticsTransitionContextValue = {
  readonly pendingLoading: PendingSeasonLoading | null;
  readonly getPendingSeasonId: () => string | null | undefined;
  readonly beginTransition: (
    targetSeasonId: string | null,
    loadingText: string,
    triggerElement: HTMLButtonElement | null,
  ) => void;
  readonly completeTransition: (
    settledText: string,
    triggerElement: HTMLButtonElement | null,
  ) => void;
  readonly cancelTransition: () => void;
};

const StatisticsTransitionContext =
  createContext<StatisticsTransitionContextValue | null>(null);

export function writeRef<T>(ref: { current: T }, value: T) {
  // eslint-disable-next-line functional/immutable-data -- Synchronous ref updates prevent passive-effect focus races and listener churn.
  ref.current = value;
}

function clearTransitionTimer(active: ActiveTransition) {
  if (active.timerId !== null) {
    clearTimeout(active.timerId);
  }
}

function isWithinTriggerOrListbox(
  triggerElement: HTMLButtonElement | null,
  node: EventTarget | Element | null,
): boolean {
  if (triggerElement === null || !(node instanceof Node)) {
    return false;
  }
  if (triggerElement.contains(node)) {
    return true;
  }
  const listboxId = triggerElement.getAttribute('aria-controls');
  if (!listboxId) {
    return false;
  }
  return document.getElementById(listboxId)?.contains(node) ?? false;
}

export function StatisticsTransitionProvider({
  children,
}: {
  children: ReactNode;
}) {
  const pathname = usePathname();
  const prevPathnameRef = useRef(pathname);
  const activeRef = useRef<ActiveTransition | null>(null);
  const focusListenerRef = useRef<((event: FocusEvent) => void) | null>(null);
  const [announcement, setAnnouncement] = useState('');
  const [pendingLoading, setPendingLoading] =
    useState<PendingSeasonLoading | null>(null);

  const detachFocusListener = useCallback(() => {
    if (focusListenerRef.current !== null) {
      document.removeEventListener('focusin', focusListenerRef.current);
      writeRef(focusListenerRef, null);
    }
  }, []);

  const attachFocusListener = useCallback(() => {
    if (focusListenerRef.current !== null) {
      return;
    }
    const handleFocusIn = (event: FocusEvent) => {
      const active = activeRef.current;
      if (active === null) {
        return;
      }
      // Radix Select returns focus to the trigger after onValueChange closes the menu;
      // moving focus elsewhere while pending cancels restoration.
      const onTrigger = isWithinTriggerOrListbox(
        active.triggerElement,
        event.target,
      );
      writeRef(activeRef, { ...active, restoreFocus: onTrigger });
    };
    writeRef(focusListenerRef, handleFocusIn);
    document.addEventListener('focusin', handleFocusIn);
  }, []);

  const beginTransition = useCallback(
    (
      targetSeasonId: string | null,
      loadingText: string,
      triggerElement: HTMLButtonElement | null,
    ) => {
      const previous = activeRef.current;
      if (previous !== null) {
        clearTransitionTimer(previous);
      }

      // Attach synchronously before checking activeElement so focus on this
      // trigger or its open listbox (even on fast cached remounts) is captured.
      attachFocusListener();
      const focusOnTrigger = isWithinTriggerOrListbox(
        triggerElement,
        document.activeElement,
      );
      const loadingVisible = previous?.loadingVisible ?? false;

      if (loadingVisible) {
        writeRef(activeRef, {
          targetSeasonId,
          loadingText,
          triggerElement,
          restoreFocus: focusOnTrigger,
          loadingVisible: true,
          timerId: null,
        });
        setPendingLoading({ seasonId: targetSeasonId, loadingText });
        setAnnouncement(loadingText);
        return;
      }

      const nextBase: ActiveTransition = {
        targetSeasonId,
        loadingText,
        triggerElement,
        restoreFocus: focusOnTrigger,
        loadingVisible: false,
        timerId: null,
      };
      const timerId = setTimeout(() => {
        const current = activeRef.current;
        if (
          current === null ||
          current.targetSeasonId !== nextBase.targetSeasonId ||
          current.loadingText !== nextBase.loadingText ||
          current.timerId !== timerId
        ) {
          return;
        }
        writeRef(activeRef, {
          ...current,
          loadingVisible: true,
          timerId: null,
        });
        setPendingLoading({
          seasonId: current.targetSeasonId,
          loadingText: current.loadingText,
        });
        setAnnouncement(current.loadingText);
      }, LOADING_STATUS_DELAY_MS);
      writeRef(activeRef, { ...nextBase, timerId });
    },
    [attachFocusListener],
  );

  const completeTransition = useCallback(
    (settledText: string, triggerElement: HTMLButtonElement | null) => {
      const active = activeRef.current;
      if (active === null) {
        return;
      }
      clearTransitionTimer(active);
      detachFocusListener();
      writeRef(activeRef, null);
      setPendingLoading((prev) => (prev === null ? prev : null));
      setAnnouncement(settledText);
      if (active.restoreFocus && triggerElement !== null) {
        triggerElement.focus({ preventScroll: true });
      }
    },
    [detachFocusListener],
  );

  const cancelTransition = useCallback(() => {
    const active = activeRef.current;
    if (active === null) {
      return;
    }
    clearTransitionTimer(active);
    const hadVisibleLoading = active.loadingVisible;
    detachFocusListener();
    writeRef(activeRef, null);
    setPendingLoading((prev) => (prev === null ? prev : null));
    if (hadVisibleLoading) {
      setAnnouncement('');
    }
  }, [detachFocusListener]);

  const getPendingSeasonId = useCallback(
    () => activeRef.current?.targetSeasonId,
    [],
  );

  useEffect(() => {
    if (prevPathnameRef.current === pathname) {
      return;
    }
    writeRef(prevPathnameRef, pathname);
    // Child StatisticsContent effects run first and call completeTransition on season
    // switches; if a transition is still active here, we moved to a sibling route.
    if (activeRef.current !== null) {
      cancelTransition();
    }
  }, [cancelTransition, pathname]);

  useEffect(
    () => () => {
      if (activeRef.current !== null) {
        clearTransitionTimer(activeRef.current);
        writeRef(activeRef, null);
      }
      detachFocusListener();
    },
    [detachFocusListener],
  );

  const value = useMemo(
    () => ({
      pendingLoading,
      getPendingSeasonId,
      beginTransition,
      completeTransition,
      cancelTransition,
    }),
    [
      pendingLoading,
      getPendingSeasonId,
      beginTransition,
      completeTransition,
      cancelTransition,
    ],
  );

  return (
    <StatisticsTransitionContext.Provider value={value}>
      <StatusText
        visuallyHidden
        role="status"
        aria-live="polite"
        aria-atomic="true"
      >
        {announcement}
      </StatusText>
      {children}
    </StatisticsTransitionContext.Provider>
  );
}

export function useStatisticsTransition(): StatisticsTransitionContextValue | null {
  return useContext(StatisticsTransitionContext);
}
