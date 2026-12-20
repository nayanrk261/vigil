# QA scripts

These scripts create only `qa-` data and never print authentication tokens.

- `npm run qa:api` runs the 37-check API lifecycle suite.
- `npm run qa:resilience` runs the 23-check authorization, retry, pause/resume, and scheduler suite.
- `node scripts/qa/qa-webhook-4xx.mjs` verifies that a webhook HTTP 400 is not retried.

The default API is `http://localhost:3000/api/v1`. Override it with `QA_API_URL`; override the fake service with `QA_FAKE_URL`. Localhost and loopback targets are accepted automatically. Any non-local API target is refused unless `QA_CONFIRM=yes` is explicitly set after verifying that the target is a development or test environment.

Run the API and fake service first:

```text
npm start
npm run fake-service
```

The resilience suite takes several minutes because it observes real scheduler intervals. All scripts restore the fake service to healthy mode in `finally` cleanup.
