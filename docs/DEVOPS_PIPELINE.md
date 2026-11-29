# CI, DevSecOps and releases

## Current pipeline

`.github/workflows/ci.yml` runs on pushes to and pull requests targeting `main` or `develop`. The five jobs are independent. The separate `publish-ghcr.yml` workflow requires a manual dispatch, explicit public-distribution approval, a source commit on `main` and successful CI for that commit.

~~~mermaid
flowchart TD
  Change["Push or PR targeting main or develop"] --> FE["Frontend tests and production build"]
  Change --> BE["Backend tests and isolated MongoDB integration"]
  Change --> E2E["Chromium end-to-end with disposable fixtures"]
  Change --> Compose["Production Compose validation"]
  Change --> Scan["Deployment image build and inspection"]
  Scan --> Checks["Non-root and exclusion checks; Trivy filesystem and image scans"]
  FE --> Gate["Successful CI for exact main commit"]
  BE --> Gate
  E2E --> Gate
  Compose --> Gate
  Checks --> Gate
  Gate --> Release["Manual GHCR release with public-distribution approval"]
  Release --> Images["Build and scan image; run isolated synthetic and faculty smoke checks"]
  Images --> GHCR["Publish and verify immutable public GHCR digest"]
  GHCR --> Manual["Operator-led EC2 deployment and health checks"]
~~~

CI uses GitHub-hosted Linux runners, lockfile installs and synthetic fixtures. Browser and backend tests use disposable data. The deployment image serves the SPA and API from the same origin. The image inspection checks the runtime user and build-context exclusions. Trivy gates scan source and the same-origin and split Compose images. The release workflow records registry visibility and verifies manifest and image configuration identity. A successful build or image publication does not deploy the application.

## Verification evidence

| Area | Observed status |
| --- | --- |
| Hosted faculty release | [Main CI](https://github.com/AdityaParashar619/campus_swap/actions/runs/45886389994) and [release run 45886722396](https://github.com/AdityaParashar619/campus_swap/actions/runs/45886722396) passed for faculty release commit `357fff8b7ae44c3002895201026c4e9c041ce3e1`. |
| Live faculty demo | Manually deployed as `ghcr.io/adityaparashar619/campusswap@sha256:249c8623b771dc9b5ac18196c1c87587c9048fa81a8b68552747f351d4f7b3ed`. Previous checks confirmed HTTPS, liveness, Atlas readiness and availability of email auth flows. The owner confirmed manual functional acceptance, including academic publication and campus map images. |
| Hosted CD prerequisites | GitHub OIDC and a scoped Session Manager handshake succeeded. The [hosted executor probe](https://github.com/AdityaParashar619/campus_swap/actions/runs/45902980386) lacked the expected result markers and recorded no deployment. |
| Local rehearsal | Digest and faculty-runtime guards, deployment locking, health checks, and failure recovery were exercised with disposable or simulated inputs. Cross-release rollback on the live host remains unverified. |

## Phase 5.0F deferred

Phase 5.0F is **deferred and partially implemented**. [PR #11](https://github.com/AdityaParashar619/campus_swap/pull/11) remains open and unmerged. It preserves a proposed replacement for the interactive executor using a dedicated Systems Manager Command document and a policy scoped to that document and the existing instance. The Terraform additions and policy update for this replacement were not applied. Its hosted probe and deployment were not dispatched. The [manual runbook](../ops/aws-demo/README.md) remains the operational deployment procedure.

Four jobs passed in the historical [PR #11 CI](https://github.com/AdityaParashar619/campus_swap/actions/runs/46266581537), including frontend, backend, Chromium and Compose validation. The deployment image build and inspection job failed at the **split Compose frontend image** Trivy scan. The scan reported these six HIGH findings in `libxml2` with installed version `2.13.9-r3`.

| Finding | Fixed version reported by Trivy |
| --- | --- |
| CVE-2026-11979 | `2.13.9-r5` |
| CVE-2026-86138 | `2.13.9-r4` |
| CVE-2026-86139 | `2.13.9-r4` |
| CVE-2026-86140 | `2.13.9-r4` |
| CVE-2026-86142 | `2.13.9-r4` |
| CVE-2026-86143 | `2.13.9-r4` |

The pinned Nginx Alpine base supplied the vulnerable package through its XSLT and njs modules. [PR #13](https://github.com/AdityaParashar619/campus_swap/pull/13) retained the base digest and runtime UID 101, and installed Alpine 3.24 libxml2 2.13.9-r5 in the split frontend image. Trivy 0.76.2 confirmed all six findings cleared, with zero HIGH, zero CRITICAL and four MEDIUM findings in the patched image. All [five PR jobs](https://github.com/AdityaParashar619/campus_swap/actions/runs/46294648466) and all [five post-merge main jobs](https://github.com/AdityaParashar619/campus_swap/actions/runs/46295717190) passed, including Trivy.

The separately built same-origin image recorded for the live deployment was inspected by its exact GHCR digest. Its package inventory and runtime files contained no libxml2, so the six findings do not affect that artifact. The fix changes future Compose frontend builds. The live release, CD status and PR #11 remain unchanged.

- **Continuous deployment.** Release verification and OIDC have hosted evidence. The automated execution path has no successful hosted application cutover.
- **Rollback.** Local simulations exercised the proposed recovery logic. A hosted cross-release rollback has never been verified. The synthetic-only release is ineligible for the faculty database.
- **Bounded logs.** The proposed Docker `local` driver, with three files capped at 10 MiB each, was rehearsed locally. The live container was never recreated to activate this setting.

## Future improvements

After the freeze is lifted and CD is approved for reconsideration, review PR #11 against current main and require a fresh CI run. A separate isolated exercise can validate rollback between two approved faculty-compatible releases. Review log rotation at the next approved maintenance window. Consider shared socket state and rate limits only if the system moves beyond a single application instance.
