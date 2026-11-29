# Development setup

Use Node.js 22 and npm for source development. Install Docker with Compose for the recommended local stack. A direct backend run also requires a separate local MongoDB instance. Use local credentials and a database dedicated to development.

## Docker Compose

1. Copy the root `.env.example` to `.env`.
2. Set different random values of at least 32 characters for `JWT_SECRET` and `OTP_PEPPER`.
3. Select a mail mode. For local development without an external inbox, set `EMAIL_PROVIDER=resend`, `OTP_MOCK_ENABLED=true` and `RESEND_TEST_MODE=false`. The browser's development mail preview is available when mock delivery is enabled. For local real email, follow the [email setup guide](EMAIL_OTP_CONFIGURATION.md).
4. Keep demo seeding or administrator bootstrap disabled unless intentionally working with disposable local data.

```sh
docker compose up -d --build
docker compose ps
docker compose logs --tail 100 backend
```

Open [localhost:8080](http://localhost:8080). Compose publishes the Nginx frontend, uses an internal backend port, and stores local MongoDB data in a named volume. `docker compose stop` stops the services and preserves the volume. Avoid volume-removal flags when maintaining existing development data.

## Vite and Node development

Start the Compose stack, then run Vite from the repository root.

```sh
npm --prefix frontend ci
npm --prefix frontend run dev
```

Open [localhost:5173](http://localhost:5173). The checked-in Vite proxy forwards `/api` and `/socket.io` to the Compose frontend at port 8080. If you change that port, update the proxy target for your local run.

For a direct Node run, copy `backend/.env.example` to `backend/.env`. Configure `MONGO_URI` privately for your dedicated local database, set the same local mail-mode choices and add `http://localhost:5173` to the backend frontend-origin settings as appropriate. Configure `VITE_API_BASE_URL` and `VITE_SOCKET_URL` in a local frontend environment file to use the direct backend origin and bypass the default Compose proxy. These frontend values are public URLs.

```sh
npm --prefix backend ci
npm --prefix backend run dev
```

Cloudinary credentials are needed for managed uploads. Use an isolated environment or approved namespace for local media. Keep secret values in backend settings only.

## Checks

From the repository root:

```sh
npm --prefix backend test
npm --prefix frontend test
npm --prefix frontend run build
```

Integration and Chromium tests use disposable MongoDB and synthetic fixtures. Local test runs may skip integration files when the required isolated configuration is absent. [CI configuration](../.github/workflows/ci.yml) and the [test runner](../ops/run-ci-tests.mjs) define the verified hosted setup. The default Playwright base URL is loopback port 8081 and can be overridden by `E2E_BASE_URL`. Use an isolated stack for browser tests.

When `/health` returns 503, check local MongoDB connectivity and backend logs. If a Vite API request receives HTML, check the proxy target and backend readiness. Keep resolved Compose output and logs containing private settings local.
