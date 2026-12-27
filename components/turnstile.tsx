'use client';

import {
  useEffect,
  useRef,
  useImperativeHandle,
  forwardRef,
  type ForwardedRef,
} from 'react';

type TurnstileSize = 'normal' | 'compact' | 'flexible';
type TurnstileAppearance = 'always' | 'execute' | 'interaction-only';

declare global {
  interface Window {
    turnstile?: {
      render: (
        container: string | HTMLElement,
        options: {
          sitekey: string;
          callback?: (token: string) => void;
          'error-callback'?: () => void;
          'expired-callback'?: () => void;
          'before-interactive-callback'?: () => void;
          'after-interactive-callback'?: () => void;
          theme?: 'light' | 'dark' | 'auto';
          size?: TurnstileSize;
          appearance?: TurnstileAppearance;
        },
      ) => string;
      reset: (widgetId: string) => void;
      remove: (widgetId: string) => void;
    };
  }
}

export interface TurnstileRef {
  reset: () => void;
}

interface TurnstileCallbacks {
  onVerify: (token: string) => void;
  onError?: () => void;
  onExpire?: () => void;
  onReady?: () => void;
  onLoadError?: () => void;
  onBeforeInteractive?: () => void;
  onAfterInteractive?: () => void;
}

interface TurnstileProps extends TurnstileCallbacks {
  siteKey: string;
  theme?: 'light' | 'dark' | 'auto';
  size?: TurnstileSize;
  appearance?: TurnstileAppearance;
}

const COMPACT_WIDTH_THRESHOLD_PX = 300;
const widgetIds = new WeakMap<HTMLDivElement, string>();
const widgetCallbacks = new WeakMap<HTMLDivElement, TurnstileCallbacks>();

function TurnstileRender(
  {
    siteKey,
    onVerify,
    onError,
    onExpire,
    onReady,
    onLoadError,
    onBeforeInteractive,
    onAfterInteractive,
    theme = 'auto',
    size,
    appearance = 'always',
  }: TurnstileProps,
  ref: ForwardedRef<TurnstileRef>,
) {
  const turnstileRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = turnstileRef.current;
    if (!element) {
      return;
    }
    widgetCallbacks.set(element, {
      onVerify,
      onError,
      onExpire,
      onReady,
      onLoadError,
      onBeforeInteractive,
      onAfterInteractive,
    });
  }, [
    onVerify,
    onError,
    onExpire,
    onReady,
    onLoadError,
    onBeforeInteractive,
    onAfterInteractive,
  ]);

  const getWidgetId = () => {
    const element = turnstileRef.current;
    if (!element) {
      return '';
    }
    return widgetIds.get(element) ?? '';
  };

  useImperativeHandle(ref, () => ({
    reset: () => {
      const widgetId = getWidgetId();
      if (widgetId && window.turnstile) {
        window.turnstile.reset(widgetId);
      }
    },
  }));

  useEffect(() => {
    const container = turnstileRef.current;
    if (!siteKey || !container) {
      return;
    }

    const scriptId = 'cloudflare-turnstile-script';
    const existingScript = document.getElementById(scriptId);
    const activeScript: HTMLScriptElement =
      existingScript instanceof HTMLScriptElement
        ? existingScript
        : document.createElement('script');
    const createdNewScript = !(existingScript instanceof HTMLScriptElement);

    const lifecycle = new AbortController();
    const { signal } = lifecycle;
    const handleLoadError = () => {
      widgetCallbacks.get(container)?.onLoadError?.();
    };

    const renderWidget = () => {
      if (window.turnstile) {
        const resolvedSize: TurnstileSize =
          size ??
          (container.clientWidth > 0 &&
          container.clientWidth < COMPACT_WIDTH_THRESHOLD_PX
            ? 'compact'
            : 'normal');

        const widgetId = window.turnstile.render(container, {
          sitekey: siteKey,
          callback: (token: string) =>
            signal.aborted
              ? undefined
              : widgetCallbacks.get(container)?.onVerify(token),
          'error-callback': () =>
            signal.aborted
              ? undefined
              : widgetCallbacks.get(container)?.onError?.(),
          'expired-callback': () =>
            signal.aborted
              ? undefined
              : widgetCallbacks.get(container)?.onExpire?.(),
          'before-interactive-callback': () =>
            signal.aborted
              ? undefined
              : widgetCallbacks.get(container)?.onBeforeInteractive?.(),
          'after-interactive-callback': () =>
            signal.aborted
              ? undefined
              : widgetCallbacks.get(container)?.onAfterInteractive?.(),
          theme,
          size: resolvedSize,
          appearance,
        });
        widgetIds.set(container, widgetId);
        widgetCallbacks.get(container)?.onReady?.();
      } else {
        handleLoadError();
      }
    };

    if (createdNewScript) {
      activeScript.setAttribute('id', scriptId);
      activeScript.setAttribute(
        'src',
        'https://challenges.cloudflare.com/turnstile/v0/api.js',
      );
      activeScript.setAttribute('async', '');
      activeScript.setAttribute('defer', '');
      // Keep failure cleanup attached even if every widget has unmounted.
      activeScript.addEventListener('error', () => activeScript.remove(), {
        once: true,
      });
      activeScript.addEventListener(
        'load',
        () => {
          if (!window.turnstile) {
            activeScript.remove();
          }
        },
        { once: true },
      );
      activeScript.addEventListener('load', renderWidget, { signal });
      activeScript.addEventListener('error', handleLoadError, { signal });
      document.body.appendChild(activeScript);
    } else if (window.turnstile) {
      renderWidget();
    } else {
      activeScript.addEventListener('load', renderWidget, { signal });
      activeScript.addEventListener('error', handleLoadError, { signal });
    }

    return () => {
      lifecycle.abort();
      const widgetId = widgetIds.get(container);
      if (widgetId !== undefined) {
        widgetIds.delete(container);
        window.turnstile?.remove(widgetId);
      }
    };
  }, [siteKey, theme, size, appearance]);

  return <div ref={turnstileRef} />;
}

export const Turnstile = forwardRef<TurnstileRef, TurnstileProps>(
  TurnstileRender,
);
