/** Validate production secrets and mail configuration before serving requests. */
export async function register(): Promise<void> {
  if (
    process.env.NEXT_RUNTIME !== 'nodejs' ||
    process.env.NODE_ENV !== 'production'
  ) {
    return;
  }
  const { validateProductionEnv } = await import('./lib/env/validate');
  const result = validateProductionEnv();
  if (!result.valid) {
    throw new Error(
      `Invalid production configuration: ${result.errors.join(' ')}`,
    );
  }
}
