# Production deployment preflight

Install dependencies with `npm ci`, then run from the repository root with the pinned Node version:

```sh
node --import tsx scripts/deploy-preflight.ts
```

This uses the installed `tsx` runner from the lockfile and checks the environment inherited by the process. Supply settings through your usual secure environment mechanism; it does not load an `.env` file. Put this command before the deployment command in a production deploy script or shell chain so a non-zero exit stops deployment. It reports configuration errors and warnings without printing values and exits with status 1 when validation fails. It does not connect to services, verify credentials, or change settings. The existing `scripts/check-production-env.ts` remains available for direct checks.

SMTP and Turnstile being absent are warnings in the existing validator; a
passing check does not establish that either service is ready for launch.
