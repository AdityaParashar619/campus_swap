# CampusSwap faculty demo on AWS

The existing us-east-1 EC2 instance uses Docker Compose with loopback app access, Nginx with a trusted IP certificate, and an external Atlas Free database. Use the existing host Terraform state. A fresh apply of the root directory would propose another host. The Compose and Nginx files illustrate the existing faculty configuration. CD updates only the app image and container log settings through a Compose override.

Keep the existing mode-0600 /opt/campusswap/runtime.env on the host. It contains the private Gmail, Atlas and Cloudinary runtime configuration. Preserve domain-wide SATI registration, the faculty Cloudinary namespace, real accounts and content. Bootstrap, seeding and private evidence stay disabled. Keep Atlas access bound to the host IPv4 /32 and preserve the existing Certbot timer and ACME webroot. The CD state needs only the AWS account and instance identifiers.

## Enable after approval

1. Publish the Run Command correction after approval and normal CI. Reuse the existing main-only campusswap-demo GitHub environment, OIDC role and environment variables.
2. In the existing private CD state, review a saved plan with one new Command document and one inline policy update. Preserve the existing operator Session Manager document and access. Apply the approved CD plan only.
3. The existing 15-minute OIDC role can send only CampusSwapDeployRelease to the demo EC2 instance. GetCommandInvocation is read-only and has no resource-level IAM support, so its grant uses Resource "*" with a us-east-1 condition. There is no list permission. The deployment role has no StartSession, OpenDataChannel, TerminateSession, or access to AWS-RunShellScript.
4. For activation, dispatch from main using release run 45886722396. The job checks the existing digest and invokes the versioned Command document with a fixed read-only probe. A successful probe permits the one deployment invocation. Verify native status and exit code, trusted HTTPS, liveness, Atlas readiness and bounded logs. A same-digest restart is needed only to enable log rotation.
5. For future releases, use the existing explicit public-distribution GHCR workflow on main. The existing CI, Trivy and synthetic smoke stay in place. A second isolated smoke tests faculty startup with representative existing accounts. The workflow records the verified immutable digest in a run-attempt artifact. Dispatch CD with that successful release run ID. The deploy verifier checks exact repository, workflow, attempt, main ancestry, successful gates, artifact, anonymous manifest hash, and registry config revision before obtaining AWS credentials. Release artifacts expire after 30 days.

## Rollback and basic monitoring

The GitHub concurrency group and host flock serialize deployments. The candidate first checks faculty settings and the live Atlas identities and required indexes without starting the application server. The only trusted initial predecessor is the pinned faculty baseline. Later predecessors must match the recorded verified image and be healthy and cached. After the app-only cutover, the script verifies the exact digest, bounded Docker logs, loopback and HTTPS liveness and readiness, and email-flow capability. Failure restores the previous verified image and still fails the job. The original synthetic digest is ineligible. After an unknown Run Command outcome, verify the actual running digest, the override, last-verified-image and previous-image before retrying. A manual recovery must use the same host lock and a cached, verified faculty-compatible digest. When restoring the override manually, update last-verified-image only after recovery checks pass.

Use an authorized Session Manager console session and share only sanitized log excerpts.

~~~sh
cd /opt/campusswap
sudo docker compose ps
sudo docker compose logs --tail 100 app
sudo tail -n 50 /var/log/nginx/access.log /var/log/nginx/error.log
curl --fail http://127.0.0.1:8080/live
curl --fail http://127.0.0.1:8080/health
sudo docker stats --no-stream
df -h /
free -h
sudo systemctl list-timers snap.certbot.renew.timer
sudo /snap/bin/certbot certificates
~~~

When recreating app manually, use both Compose files if compose.release.yml exists, with --no-deps and --pull never. Preserve Nginx and certificate renewal. The app uses Docker's local log driver with a 10 MiB cap per file and three files. No paid monitoring or new compute is required; existing host, disk and IPv4 usage continue against the Free Plan.

## Teardown by December 18, 2026

Disable deployment by removing environment approval/access and disabling the deployment role. Review separate destroy plans for the CD and original host states. Check other consumers before removing a CD-managed OIDC provider. The host plan should target only the existing demo instance and its owned disk, instance profile, role, attachment and security group. Existing unrelated AWS infrastructure and Atlas data require separate decisions. Approve each exact destroy plan before applying it. Keep Terraform state, plans, local variables, encrypted handoffs and runtime files outside Git.
