# CampusSwap

CampusSwap is a student-run B.Tech project for Samrat Ashok Technological Institute, Vidisha. It brings a campus marketplace, peer networking and college services into one web application. Eligible SATI students can register through institutional inbox verification.

[Live faculty demo](https://98.92.209.167/) · [Feature inventory and architecture](docs/ARCHITECTURE.md) · [Local setup](docs/DEVELOPMENT_SETUP.md)

The faculty demo is manually deployed on AWS. Its teardown target is **December 18, 2026**. Feature development is frozen. Phase 5.0F continuous deployment is **deferred and partially implemented**. See the [release and verification record](docs/DEVOPS_PIPELINE.md#phase-50f-deferred).

## Application Preview

### CampusSwap — Student Ecosystem

![CampusSwap Landing Page](docs/screenshots/landing-page.png)

### Student Marketplace

Discover, search, filter and list campus essentials within the verified student community.

![Marketplace](docs/screenshots/marketplace.png)

### Academic Resources

Access department-specific syllabi, timetables and published academic resources.

![Academic Resources](docs/screenshots/academic-resources.png)

### Interactive Campus Map

Explore campus buildings, hostels, departments and facilities using an interactive map powered by Leaflet and OpenStreetMap.

![Campus Map](docs/screenshots/campus-map.png)

### Responsive Mobile Experience

CampusSwap provides a responsive interface for desktop and mobile browsers.

<img src="docs/screenshots/mobile-dashboard.png" alt="Mobile Dashboard" width="300" />

## Admin Page

CampusSwap provides a admin page, where admin can control or manage the application.
![Admin Page](docs/screenshots/admin-page.png)

## What it covers

- Marketplace listings, photos, search and favorites
- Student profiles, connections, chat, notifications, shared notes and community requests
- Personalized academic resources, targeted notices, a campus map and student issue tracking
- Administrative publishing, issue review and moderation with server-side access controls

## Start locally

Install Docker with the Compose plugin. Copy `.env.example` to `.env` in the repository root. Set distinct random values for `JWT_SECRET` and `OTP_PEPPER` and choose a development mail mode from the setup guide.

```sh
docker compose up -d --build
```

Open [localhost:8080](http://localhost:8080). Use the [development guide](docs/DEVELOPMENT_SETUP.md) for Vite hot reload, direct backend development and isolated tests.

## Stack

| Technology | Role in CampusSwap |
| --- | --- |
| React, Vite, React Router and Tailwind CSS | A single browser application with reusable UI, route-level code splitting and a static production build. |
| Node.js 22 and Express | The REST API and feature modules share one runtime and HTTP server. |
| MongoDB and Mongoose | Schemas, document validation and indexes support both embedded feature data and references between collections. |
| Socket.IO | Authenticated chat, typing and notification updates over the same application origin. |
| Leaflet and OpenStreetMap | Interactive campus markers and map tiles, with a list and directions links alongside the map. |
| Cloudinary and Nodemailer | Media delivery and Gmail SMTP for inbox OTP on the faculty deployment. A Resend adapter is also implemented. |
| Docker, Nginx, GitHub Actions, Trivy and GHCR | Reproducible containers, HTTPS ingress, isolated CI and scanned images identified by digest. |

## Engineering documentation

| Guide | Contents |
| --- | --- |
| [Architecture](docs/ARCHITECTURE.md) | Feature inventory, frontend and backend boundaries, authentication and real-time flows |
| [Database design](docs/DATABASE_DESIGN.md) | Model inventory, indexes and entity relationships |
| [API reference](docs/API_DOCUMENTATION.md) | Major routes, access requirements and lifecycle operations |
| [Security](docs/SECURITY.md) | Implemented controls, deployment restrictions and known limitations |
| [CI and release pipeline](docs/DEVOPS_PIPELINE.md) | Hosted evidence, deferred CD work and future improvements |
| [AWS operations](ops/aws-demo/README.md) | Manual deployment, recovery, monitoring and teardown |
