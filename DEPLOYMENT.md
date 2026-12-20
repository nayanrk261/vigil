# Deploying Vigil

This guide deploys MongoDB to Atlas, the API to Render, and the React client to Vercel. Keep credentials in each platform's encrypted environment settings; never commit them.

## 1. MongoDB Atlas

1. Create an Atlas project and cluster.
2. Under **Database Access**, create a dedicated application user with a strong generated password and read/write access to a database named `vigil`.
3. Under **Network Access**, allow Render's outbound addresses where your Render plan supplies them. If a fixed egress address is unavailable, Atlas's broad allowlist is operationally convenient but less restrictive; protect the database with unique credentials and revisit the rule when fixed egress is available.
4. Copy the driver connection string, replace its placeholders, and make sure its database path is `/vigil`.

## 2. Render API

Create a Web Service from this repository with:

- Root directory: `server`
- Runtime: Node
- Build command: `npm install`
- Start command: `npm start`
- Health check path: `/api/v1/health`

Set these environment variables in Render:

| Variable | Example | Notes |
| --- | --- | --- |
| `NODE_ENV` | `production` | Required for production security behavior. |
| `PORT` | `10000` | Render normally supplies this automatically. |
| `MONGO_URI` | `mongodb+srv://USER:PASSWORD@CLUSTER.mongodb.net/vigil` | Atlas URI; keep secret. |
| `JWT_SECRET` | a generated 32+ character value | Keep secret and stable. |
| `JWT_EXPIRES_IN` | `7d` | Optional token lifetime. |
| `CORS_ORIGIN` | `https://your-vigil.vercel.app` | Exact frontend origin, no trailing slash; comma-separate multiple origins. |
| `TRUST_PROXY` | `1` | Required so IP rate limits see Render's proxy correctly. |
| `GLOBAL_RATE_LIMIT_WINDOW_MS` | `900000` | Optional; 15 minutes. |
| `GLOBAL_RATE_LIMIT_MAX` | `300` | Optional production default. |
| `AUTH_RATE_LIMIT_WINDOW_MS` | `900000` | Optional; 15 minutes. |
| `AUTH_RATE_LIMIT_MAX` | `10` | Optional production default. Successful logins do not consume this limit. |
| `CHECK_RETENTION_DAYS` | `7` | Optional check TTL override. |
| `ALERT_DELIVERY_RETENTION_DAYS` | `30` | Optional delivery-log TTL override. |
| `ALERT_HMAC_SECRET` | a generated secret | Optional webhook signature secret. |
| `SMTP_HOST` | `smtp.example.com` | Optional email delivery. Render free services block outbound SMTP. |
| `SMTP_PORT` | `587` | Optional. |
| `SMTP_SECURE` | `false` | Use `true` for implicit TLS. |
| `SMTP_USER` | provider username | Optional secret. |
| `SMTP_PASS` | provider password | Optional secret. |
| `SMTP_FROM` | `Vigil <alerts@example.com>` | Optional sender identity. |
| `MAILTRAP_HOST` | `sandbox.smtp.mailtrap.io` | Development-only fallback. |
| `MAILTRAP_PORT` | `2525` | Development-only. |
| `MAILTRAP_SECURE` | `false` | Development-only. |
| `MAILTRAP_USER` | Mailtrap username | Development-only secret. |
| `MAILTRAP_PASS` | Mailtrap password | Development-only secret. |

Deploy once to obtain the Render URL. A healthy API returns `200` with `{"status":"ok","db":"up"}` at `/api/v1/health`.

## 3. Vercel client

Import the repository into Vercel with:

- Root directory: `client`
- Framework preset: Vite
- Build command: `npm run build`
- Output directory: `dist`
- Environment variable `VITE_API_URL=https://your-api.onrender.com/api/v1`

After Vercel assigns the production URL, update Render's `CORS_ORIGIN` to that exact origin without a trailing slash, then redeploy the API. The included `vercel.json` sends client-side routes to `index.html`.

## 4. Keep the free API warm

Configure UptimeRobot to request `https://your-api.onrender.com/api/v1/health` every five minutes. This reduces—but does not eliminate—free-tier cold starts. Do not use an authenticated endpoint for the monitor.

## Post-deploy smoke test

- Health returns `200` and reports the database up.
- Register a test user with a strong password, then log in and refresh the browser.
- Create a project with a GitHub repository URL.
- Create a service pointing to a public HTTPS endpoint and wait for checks.
- Verify the dashboard, service stats, and incident pages load.
- Create a public HTTPS webhook rule and exercise one alert event.
- Confirm an unlisted browser origin is rejected by CORS.
- Confirm private, loopback, credential-bearing, and metadata service URLs are rejected.
- Remove the deployment smoke-test data when your data-retention policy permits it.

## Troubleshooting

- **CORS error:** `CORS_ORIGIN` must equal the browser origin exactly, including scheme and port, with no path or trailing slash. Redeploy Render after changing it.
- **429 responses:** wait for the configured window. Limits are per IP; ensure `TRUST_PROXY=1` on Render.
- **Atlas connection failure:** verify the database user, password encoding, `/vigil` database name, and Atlas network allowlist.
- **Slow first request:** Render free instances cold-start. The five-minute health monitor helps, but paid always-on hosting is the reliable fix.
- **Email not delivered:** Render's free tier blocks SMTP. Use a paid plan or an HTTP email provider such as Resend in a future version.
- **Webhook rejected:** production webhook targets must be public HTTP(S) URLs. Private, loopback, link-local, credential-bearing, and unsafe DNS results are blocked.
