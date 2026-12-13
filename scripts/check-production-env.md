# Production deployment preflight

Install dependencies with `npm ci`, then run from the repository root with the pinned Node version:

```sh
node --import tsx scripts/deploy-preflight.ts
```

This uses the installed `tsx` runner from the lockfile and checks the environment inherited by the local process. Supply settings through your usual secure environment mechanism; it does not load an `.env` file. Confirm that this process environment corresponds to the deployment target. A successful local check does not validate environment variables configured in a hosting provider.

To make the preflight fail closed, chain the actual deployment command with `&&` (replace the example command with your deployment command):

```sh
node --import tsx scripts/deploy-preflight.ts && ./path/to/deploy-command
```

If validation fails, the deployment command after `&&` will not run. No hosting deployment hook invokes this preflight automatically, so deployments through other paths are not blocked by it. The check reports configuration errors and warnings without printing values and exits with status 1 when validation fails. It does not connect to services, verify credentials, or change settings. The existing `scripts/check-production-env.ts` remains available for direct checks.

SMTP and Turnstile being absent are warnings in the existing validator; a
passing check does not establish that either service is ready for launch.
