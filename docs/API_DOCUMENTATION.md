# API reference

The Express API uses the `/api` prefix. Browser clients send access tokens as `Authorization: Bearer <token>`. Refresh and sign-out use the HttpOnly cookie and require the configured browser Origin. Health endpoints are public.

Responses typically include `success` with `data` or `message`. Paged endpoints can also include pagination metadata. Errors include an HTTP status, a message and a request ID. See [route declarations](../backend/routes) for exact validation and request fields.

## Identity and health

| Method | Path | Behavior |
| --- | --- | --- |
| GET | `/live`, `/api/live` | Process liveness |
| GET | `/health`, `/api/health` | Database readiness |
| GET | `/api/auth/capabilities` | Reports whether email account flows are enabled |
| POST | `/api/auth/register/student`, `/api/auth/register` | Validate institutional identity, reserve enrollment and send OTP |
| POST | `/api/auth/verify-email`, `/api/auth/resend-otp` | Verify or resend the signup code |
| POST | `/api/auth/login`, `/api/auth/refresh`, `/api/auth/logout` | Start, rotate or revoke the browser session |
| POST | `/api/auth/forgot-password`, `/api/auth/verify-reset-otp`, `/api/auth/reset-password` | Send an inbox code, exchange it for one-use reset authorization, then reset the password |
| POST | `/api/auth/register/alumni`, `/api/auth/verify-alumni-email` | Start alumni email verification in standard deployments |
| GET, PATCH | `/api/auth/me` | Retrieve the authenticated profile or edit its allowlisted fields |
| POST, PATCH | `/api/auth/me/avatar`, `/api/auth/me/password` | Upload an avatar or change the password respectively |

Authentication endpoints apply request and account rate limits where appropriate. Faculty mode disables alumni registration and development mail previews. Ordinary profile updates reject protected identity changes.

## Marketplace and community

| Method | Path | Behavior and access |
| --- | --- | --- |
| GET | `/api/listings`, `/api/listings/:id` | Listing browse and detail. The REST read endpoints are public while the SPA pages require sign-in |
| POST, PATCH, DELETE | `/api/listings`, `/api/listings/:id` | Create a listing or update/delete an owned listing |
| GET | `/api/listings/mine`, `/api/listings/saved` | Owned and saved listings |
| POST, DELETE | `/api/listings/images`, `/api/listings/images/:id` | Upload listing photos or remove an owned pending image |
| POST, PUT, DELETE | `/api/listings/:id/favorite` | Toggle, add or remove a favorite |
| GET, POST | `/api/requests` | Browse or submit a community request. Optional authentication on reads controls visibility of protected details |
| POST, PATCH | `/api/requests/:id/responses`, `/api/requests/:id/status` | Offer help or change request status under ownership rules |
| GET, POST | `/api/bounties` | Compatibility API for basic bounties. Creation requires sign-in |
| GET, POST | `/api/notes` | Search, browse or share a note after sign-in |
| POST | `/api/notes/:id/bookmark` | Toggle a bookmark |
| GET, POST | `/api/connections` | List or request connections |
| GET, PATCH | `/api/connections/suggestions`, `/api/connections/students/:userId`, `/api/connections/:id/respond` | Discover students, inspect relationship state or respond to your invitation |
| GET, POST | `/api/messages/summaries`, `/api/messages/:userId`, `/api/messages` | Read summaries or history, or send a message under chat access rules |
| GET, PATCH | `/api/notifications`, `/api/notifications/unread-count`, `/api/notifications/:id/read`, `/api/notifications/read-all` | Read notifications or mark your records read |
| GET, POST | `/api/reports/mine`, `/api/reports` | View your reports or submit a report or feedback |

## College services and administration

| Method | Path | Behavior and access |
| --- | --- | --- |
| GET | `/api/academic/my-resources` | Program- and semester-matched resources for the authenticated account |
| GET | `/api/notices`, `/api/notices/:id` | Published notices visible to the caller's audience |
| GET | `/api/campus-locations`, `/api/campus-locations/:id` | Published campus locations after sign-in |
| POST, GET | `/api/campus-issues`, `/api/campus-issues/mine`, `/api/campus-issues/:id` | Student-only submission and owner-scoped reads |
| GET | `/api/campus-issues/:id/evidence/:photoId` | Owner-scoped evidence delivery when enabled |
| GET, POST, PATCH | `/api/admin/academic-resources`, `/api/admin/academic-resources/:id`, `/api/admin/academic-resources/:id/status` | Manage academic records, publication and review |
| GET, POST, PATCH, DELETE | `/api/admin/notices` and its detail, attachment, publish and archive routes | Author and publish targeted notices and manage attachments |
| GET, POST, PATCH | `/api/admin/campus-locations` and its detail, coordinate verification, publish and archive routes | Manage the map catalogue |
| GET, PATCH, DELETE | `/api/admin/campus-issues` and its detail, status, evidence and test-report routes | Review and respond to issues. Deletion is restricted to qualifying test reports |
| GET, PATCH | `/api/admin/overview`, `/api/admin/users`, `/api/admin/listings`, `/api/admin/reports` and their actions | Moderation dashboard and permission-gated account, listing and report actions |
| GET, PATCH | `/api/admin/iam/users`, `/api/admin/iam/verifications/alumni` and their detail/action routes | Permission-gated account status, roles and alumni review |

The legacy moderation administrator can manage campus features through their role checks. IAM role assignment and alumni review use separate permissions.
