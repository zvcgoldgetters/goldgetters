# Production environment check

Install dependencies with `npm ci`, then run from the repository root with the pinned Node version:

```sh
node --import tsx scripts/check-production-env.ts
```

This uses the installed `tsx` runner from the lockfile. The command checks the environment inherited by the process. Supply settings
through your usual secure environment mechanism; it does not load an `.env`
file. It reports configuration errors and warnings without printing values and
exits with status 1 when validation fails. It does not connect to services,
verify credentials, change settings, or run automatically during deployment.
SMTP and Turnstile being absent are warnings in the existing validator; a
passing check does not establish that either service is ready for launch.
