# CampusSwap faculty demo on AWS

The faculty demo uses one existing EC2 host in `us-east-1`, Docker Compose, host Nginx with a trusted IP certificate and an external Atlas Free database. Gmail sends real institutional OTPs. Cloudinary holds demonstration uploads in the isolated faculty namespace. The existing host Terraform state describes the host. A fresh apply could create duplicate infrastructure.

~~~mermaid
flowchart LR
  Visitor["Browser"] -->|"HTTPS and WebSocket upgrade"| Nginx["EC2 host Nginx and Certbot"]
  Nginx -->|"loopback port 8080"| App["Docker Compose application; serves SPA, REST and Socket.IO"]
  GHCR["Public GHCR image by digest"] -->|"operator pulls approved release"| App
  App --> Atlas["Atlas Free demo database"]
  App --> Gmail["Gmail SMTP"]
  App --> Media["Cloudinary faculty namespace"]
~~~

Keep the existing mode-0600 runtime environment on the host. Preserve the current faculty configuration, domain-wide institutional registration, Atlas access restrictions, Nginx proxy and certificate renewal. Bootstrap, seeding and private issue evidence stay disabled. Keep secrets out of command output and use an authorized operator session.

## Manual deployment

This is the procedure used for the faculty release. See [release evidence](../../docs/DEVOPS_PIPELINE.md#verification-evidence) for the approved digest and hosted CI results. Phase 5.0F automation remains [deferred](../../docs/DEVOPS_PIPELINE.md#phase-50f-deferred).

1. Confirm the release passed CI and its source and manifest match the reviewed record. Select the approved faculty-compatible image by digest. Serialize the maintenance session and record the current verified digest and Compose configuration privately. Keep that image cached if it remains eligible for recovery.
2. Pull the approved public digest without registry credentials. Check the candidate against the existing faculty runtime and Atlas database using the verified release's read-only startup check without starting its HTTP server. It checks database connectivity, required indexes and faculty identities. Stop if these checks fail.
3. Change only the app image in the existing Compose configuration. If the host uses a release override, pass both Compose files to every Compose command. Review effective image names with `docker compose config --images`. Recreate only the app container. Keep the runtime environment, Atlas, Nginx and certificate renewal in place.
4. Check the exact running image, loopback liveness, Atlas readiness, the public HTTPS page and the authentication capability endpoint. Use trusted certificate verification. Record the release and smoke-check results.

~~~sh
IMAGE='ghcr.io/adityaparashar619/campusswap@sha256:249c8623b771dc9b5ac18196c1c87587c9048fa81a8b68552747f351d4f7b3ed'
sudo docker pull "$IMAGE"
if sudo timeout 45s docker run --rm --pull never --env-file /opt/campusswap/runtime.env \
  --entrypoint node "$IMAGE" --input-type=module -e '
    import mongoose from "mongoose";
    import { connectDB, isDatabaseReady } from "./config/db.js";
    import { env } from "./config/env.js";
    try {
      if (!env.facultyDemoMode || env.pilotModeEnabled || env.emailProvider !== "gmail" ||
          process.env.CLOUDINARY_ASSET_NAMESPACE !== "campusswap-faculty") process.exit(1);
      await connectDB();
      if (!isDatabaseReady() || mongoose.connection.db.databaseName !== "campusswap_demo") process.exitCode = 1;
    } catch { process.exitCode = 1; }
    finally { await mongoose.disconnect(); }
  ' >/dev/null 2>&1; then
  echo 'Faculty database and runtime checks passed'
else
  echo 'Candidate preflight failed. Stop before modifying Compose.' >&2
fi
~~~

After the candidate passes, apply the reviewed image change and verify the cutover.

~~~sh
cd /opt/campusswap
sudo docker compose config --images
sudo docker compose up -d --no-deps --force-recreate --pull never app
sudo docker inspect --format '{{.Config.Image}}' "$(sudo docker compose ps -q app)"
curl --fail --silent --show-error http://127.0.0.1:8080/live
curl --fail --silent --show-error http://127.0.0.1:8080/health
curl --fail --silent --show-error --output /dev/null https://98.92.209.167/
curl --fail --silent --show-error https://98.92.209.167/api/health
curl --fail --silent --show-error https://98.92.209.167/api/auth/capabilities
~~~

## Recovery and monitoring

If a cutover fails, inspect the app status and logs before changing the host. To recover, use the same maintenance lock and restore the previously verified faculty-compatible digest only after confirming its runtime and database compatibility. Recreate just the app and repeat the health checks. Never use the original synthetic-only image. If no compatible predecessor is available, retain the existing database and runtime configuration while preparing a corrected release. A same-digest restart recovers a process or applies container configuration. Hosted cross-release rollback remains unverified.

~~~sh
sudo docker compose ps
sudo docker compose logs --tail 100 app
sudo tail -n 50 /var/log/nginx/access.log /var/log/nginx/error.log
sudo docker stats --no-stream
df -h /
free -h
sudo systemctl list-timers snap.certbot.renew.timer
sudo /snap/bin/certbot certificates
~~~

Share only sanitized excerpts. The proposed three-file, 10 MiB-per-file Docker log cap is awaiting live activation. Monitoring uses existing logs, health endpoints, host resource usage and certificate renewal status.

## Teardown by December 18, 2026

Review the exact host and CD Terraform states separately. Disable deployment access before teardown. Before removing an OIDC provider, check for other consumers. Review and approve each destroy plan against only the resources owned by this demo. Handle Atlas data, unrelated AWS resources and retained backups independently. Keep Terraform state, plans, runtime environment files and encrypted handoffs out of Git.
