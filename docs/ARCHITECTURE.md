# CampusSwap architecture

CampusSwap is a JavaScript modular monolith. Express and Socket.IO share one HTTP server. The faculty release serves the Vite build from Express, with Nginx terminating HTTPS on the existing EC2 instance.

```mermaid
flowchart LR
  Browser["React browser application"] -->|HTTPS and Socket.IO| Edge["Nginx reverse proxy"]
  Edge -->|Loopback| App["Node.js HTTP server"]
  App --> Static["Vite assets and SPA routes"]
  App --> API["Express API and middleware"]
  App --> RT["Socket.IO"]
  API --> Features["Feature controllers and services"]
  RT --> Features
  Features --> ODM["Mongoose"]
  ODM --> DB[("MongoDB Atlas")]
  Features --> Mail["Gmail SMTP"]
  Features --> Media["Cloudinary"]
  Browser --> Tiles["OpenStreetMap tiles"]
  Browser --> Media
```

## Implemented feature inventory

This inventory describes the repository. Availability can depend on a feature flag, the deployment mode or the caller's role. See [verification evidence](DEVOPS_PIPELINE.md#verification-evidence) for the distinction between implementation and observed release results.

| Area | Implemented behavior | Faculty deployment |
| --- | --- | --- |
| Student accounts | Institutional email and enrollment validation, inbox OTP, sign-in, session refresh, sign-out, password reset and profile editing | Domain-wide eligibility, Gmail OTP and protected academic identity fields |
| Alumni accounts | Personal-email verification followed by authorized review | Registration is disabled in demonstration modes |
| Dashboard and navigation | Authenticated entry page, responsive menus, theme settings and college-service shortcuts | Available to authenticated users |
| Marketplace | Listing creation and editing, photos, search, filtering, availability and owner controls | Available with a dedicated media namespace |
| Favorites | Save and remove marketplace listings and view the saved collection | Available |
| Student network | Discover profiles, request and respond to connections, and control contact visibility | Available to signed-in users under the relevant permission rules |
| Chat | Conversation summaries, paginated history, a limited starter message before connecting, and live message and typing events | Available under authenticated participant checks |
| Notifications | Stored activity notifications, unread count, read state and live refresh | Available |
| Community requests | Request posts, offers, owner-controlled status and offer-message authorization | Available under server-side access checks |
| Notes | Browse and search notes, share supported external files, preview and bookmark | Active from Student Community |
| My Department | Program and semester matching, verified or reference documents, and category-specific browsing fallbacks | Available. Faculty administrators can publish with a review history distinct from independent verification |
| Notice Board | Targeted, time-aware publication, details, posters, PDF preview and document actions | Available. Browser and provider support affect previews |
| Campus Map | Published location catalogue, filters, verified coordinates, markers, approved HTTPS photos and directions | Available with an image fallback when a photo cannot load |
| Campus Issues | Submit reports, track status and recent history, and view authorized administrator responses | Text reports are enabled. Private photo evidence is implemented and disabled on AWS |
| Administration | Academic resources, notices, campus locations, issue review, account and marketplace moderation, reports and feedback | Access depends on the administrator's permissions. IAM role assignment is separate from moderation |
| Legacy bounty API | List and submit basic bounty records | Retained API. The current Community Requests page uses request posts |

## Frontend

[App.jsx](../frontend/src/App.jsx) defines routes, lazy-loads feature pages, and applies protected, student-only and administrator route guards. Pages compose shared components and layouts. Auth, notifications and toasts use React context. [api.js](../frontend/src/services/api.js) centralizes Axios requests, bearer-token handling and refresh coordination. [socket.js](../frontend/src/services/socket.js) manages the authenticated Socket.IO connection and reconnects after token refresh. Vite variables are public build configuration.

## Backend

[app.js](../backend/app.js) configures request IDs, CORS, JSON limits, security middleware, health endpoints, feature routes and error handling. Feature routes invoke controllers through authentication, permission and input checks. Controllers coordinate use cases with services, utility functions and [Mongoose schemas](../backend/models). [server.js](../backend/server.js) starts the shared HTTP server, attaches Socket.IO, retries database connections and closes the server, sockets and Mongoose during shutdown.

`/live` measures process liveness. `/health` measures database readiness and returns HTTP 503 while the app is unready. The production database readiness path checks the required indexes. Business APIs sit behind the database middleware. See [database design](DATABASE_DESIGN.md) and [major endpoints](API_DOCUMENTATION.md).

## Authentication and authorization

```mermaid
sequenceDiagram
  actor Student
  participant UI as Browser
  participant API as Express
  participant DB as MongoDB
  participant Mail as Email provider
  Student->>UI: Submit institutional identity
  UI->>API: Register
  API->>DB: Reserve enrollment and store pending OTP hash
  API->>Mail: Send six-digit code
  Student->>UI: Enter code
  UI->>API: Verify email
  API->>DB: Consume challenge and activate account
  API-->>UI: Access token and HttpOnly refresh cookie
  UI->>API: Bearer token on protected request
  API->>DB: Check account status and token version
  API-->>UI: Result after role, scope and ownership checks
  UI->>API: Refresh using cookie and trusted Origin
  API->>DB: Rotate refresh session
  API-->>UI: New access token and refresh cookie
```

Passwords use bcrypt. Browser access tokens live in memory and API requests use the bearer header. The opaque refresh token is stored as a hash on the server. Password recovery sends an inbox OTP, exchanges it for a one-use reset authorization and revokes sessions after a successful reset. Backend permission and ownership checks control access. Browser guards control navigation. See [security controls and limitations](SECURITY.md).

## Real-time communication

```mermaid
sequenceDiagram
  participant A as Sender browser
  participant API as Express message API
  participant DB as MongoDB
  participant IO as Socket.IO
  participant B as Recipient browser
  B->>IO: Connect with access token
  IO->>DB: Validate identity, status and token version
  IO->>IO: Join server-derived user room
  A->>API: Send message over REST
  API->>DB: Check chat access and persist message
  API->>IO: Emit receiveMessage to recipient room
  IO-->>B: Deliver live update
  B->>API: Load history or unread state after reconnect
```

The server derives socket identity from the verified token. Typing is transient, throttled and sent only to an accepted connection. Message and notification records are persisted; Socket.IO delivers live updates to their intended user rooms. The browser can reconcile stored state through REST after reconnect. Presence, rate limits and Socket.IO rooms are process-local in the single-instance design.
