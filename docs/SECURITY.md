# Security controls and limitations

## Identity and sessions

- Student signup validates the SATI institutional domain, supported branch and enrollment format. The faculty demo accepts eligible SATI accounts outside an individual pilot list and reserves the configured administrator email. Inbox verification demonstrates mailbox control.
- Passwords use bcrypt. Signup and reset use HMAC-protected OTP hashes, expiry, attempt limits and resend cooldowns. A purpose-scoped reset code is exchanged for one-use reset authorization. Production rejects the development OTP mock.
- Short-lived access JWTs are kept in browser memory. The opaque refresh token is delivered in an HttpOnly cookie and stored as a hash on the server. Refresh rotates it. Reuse of a revoked token revokes the session family. Password and account security changes revoke sessions and invalidate applicable access tokens.
- Refresh and sign-out require a trusted Origin. Production uses HTTPS and Secure cookies. Server-side auth checks account status and token version. See [authentication flow](ARCHITECTURE.md#authentication-and-authorization).

## Access and content

- Roles and permissions are checked in backend routes. Ownership and audience checks protect write operations, targeted notices, Campus Issues records, private evidence and other scoped data. Faculty moderation and IAM administration are separate privileges.
- Profile editing rejects protected identity fields. Contact visibility is enforced by relationship and profile serialization rules. Socket.IO derives identity and room membership from validated access tokens.
- Helmet security headers, allowed origins, request size limits, input validation, rate limiting and Mongo query sanitization apply at the application boundary. The faculty same-origin image policy restricts campus location photos to approved HTTPS sources. File and link delivery follows feature-specific validation, with safe fallbacks for unavailable content.
- Production media settings isolate the faculty namespace at the application layer. Uploads use unique IDs with overwrite protection. Managed modifications and deletions verify the stored owner and namespace. Shared provider credentials still have their provider-side privileges.
- Deployment secrets live outside the repository, images and Terraform state. CI uses synthetic fixtures and its release scans stay enforced. See [CI and operations](DEVOPS_PIPELINE.md).

## Compose frontend dependency maintenance

The split Compose frontend now installs Alpine 3.24 libxml2 2.13.9-r5. Trivy 0.76.2 cleared the six HIGH findings in 2.13.9-r3 and reported zero HIGH and zero CRITICAL findings in the corrected artifact. Four MEDIUM findings remain. Hosted PR and main CI passed with the existing security gates. The recorded live same-origin digest contains no libxml2. See the [remediation evidence](DEVOPS_PIPELINE.md#phase-50f-deferred).

## Known limitations

| Area | Current boundary |
| --- | --- |
| Academic applicability | Faculty publication and independent verification have separate meaning. Publication alone does not establish a current curriculum match for an individual student |
| Private evidence | The implementation restricts retrieval and stores protected media metadata. The AWS faculty feature flag is disabled |
| Media and map sources | External hosting can restrict delivery or previews. A provider account shared across environments offers logical namespace isolation |
| Single-instance behavior | Socket.IO rooms and rate limits are process-local. Multi-instance coordination has not been validated |
| Browser client | Cookie-based refresh is implemented for the web client. A native refresh transport remains future work |
| Delivery and infrastructure | The faculty demo uses a manual release process. See [Phase 5.0F status](DEVOPS_PIPELINE.md#phase-50f-deferred) for deployment, rollback and bounded logging limits |
