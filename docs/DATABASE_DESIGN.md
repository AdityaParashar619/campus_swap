# Database design

MongoDB stores application records. Mongoose defines the allowed fields, validation and indexes. This model inventory describes the code. It contains schema metadata only.

## Model inventory

| Model | Selected fields and relationships |
| --- | --- |
| [User](../backend/models/User.js) | Email, enrollment, password hash, academic and contact fields, role, account state, token version, saved listing references and bookmarked note references |
| [EmailVerification](../backend/models/EmailVerification.js) | Email and purpose, OTP hash, attempts, expiry and pending payload or reset authorization data |
| [EnrollmentReservation](../backend/models/EnrollmentReservation.js) | Temporary email and enrollment reservation with expiry |
| [RefreshSession](../backend/models/RefreshSession.js) | User reference, token hash, family, expiry, revocation and replacement |
| [AlumniVerification](../backend/models/AlumniVerification.js) | Applicant details, expiring email token hash, review status and optional applicant and reviewer references |
| [Listing](../backend/models/Listing.js) | Owner, title, description, category, price, availability, images, hidden state and favorite count |
| [ProductImage](../backend/models/ProductImage.js) | Owner, optional listing, Cloudinary asset metadata, pending/attached/cleanup state and expiry |
| [RequestPost](../backend/models/RequestPost.js) | Owner, request content, state, optional fulfiller and embedded offers with responding user references |
| [Bounty](../backend/models/Bounty.js) | Owner and basic legacy bounty data |
| [Note](../backend/models/Note.js) | Owner, external file URL, title, program or academic metadata and bookmark count |
| [Connection](../backend/models/Connection.js) | Requester and recipient with pending, accepted or rejected state |
| [Message](../backend/models/Message.js) | Sender and receiver, text and timestamps |
| [Notification](../backend/models/Notification.js) | Recipient, event type, display metadata and read state |
| [AcademicResource](../backend/models/AcademicResource.js) | Scope, program, semester, optional session and admission batch, source, publication status, verification and actor history |
| [Notice](../backend/models/Notice.js) | Authors, publication window, program/semester audience and embedded attachment metadata |
| [CampusLocation](../backend/models/CampusLocation.js) | Name, category, building code, coordinates, verification, publication state, media URL and author references |
| [CampusIssue](../backend/models/CampusIssue.js) | Owner, optional location, status, reviewer, lifecycle timestamps and embedded evidence metadata and test-report designation |
| [Report](../backend/models/Report.js) | Reporter, target type/ID, optional target user, moderation action, status and resolver |
| [AuditLog](../backend/models/AuditLog.js) | Administrative actor, optional target user, action and request metadata |

## Entity relationships

These are logical references. MongoDB has no SQL foreign-key enforcement. Embedded offers, attachments, issue evidence metadata and publication history are stored inside their owning documents.

```mermaid
erDiagram
  USER {
    ObjectId _id PK
    string email UK
    string enrollmentNumber
    string role
    string accountStatus
  }
  LISTING {
    ObjectId _id PK
    ObjectId user FK
    string availability
  }
  PRODUCT_IMAGE {
    ObjectId _id PK
    ObjectId owner FK
    ObjectId listing FK
    string status
  }
  CAMPUS_LOCATION {
    ObjectId _id PK
    string buildingCode
    string status
  }
  CAMPUS_ISSUE {
    ObjectId _id PK
    ObjectId createdBy FK
    ObjectId campusLocation FK
    string status
  }
  USER ||--o{ LISTING : owns
  USER }o--o{ LISTING : saves
  USER ||--o{ PRODUCT_IMAGE : uploads
  LISTING o|--o{ PRODUCT_IMAGE : contains
  USER ||--o{ CONNECTION : requests
  USER ||--o{ CONNECTION : receives
  USER ||--o{ MESSAGE : sends
  USER ||--o{ MESSAGE : receives
  USER ||--o{ NOTIFICATION : receives
  USER ||--o{ REQUEST_POST : authors
  USER ||--o{ BOUNTY : authors
  USER ||--o{ NOTE : shares
  USER }o--o{ NOTE : bookmarks
  USER ||--o{ REFRESH_SESSION : owns
  USER o|--o| ALUMNI_VERIFICATION : applicant
  USER ||--o{ ACADEMIC_RESOURCE : authors
  USER ||--o{ NOTICE : authors
  USER ||--o{ CAMPUS_LOCATION : records
  USER ||--o{ CAMPUS_ISSUE : files
  CAMPUS_LOCATION o|--o{ CAMPUS_ISSUE : locates
  USER ||--o{ REPORT : files
  USER ||--o{ AUDIT_LOG : acts
```

`EmailVerification` and `EnrollmentReservation` are keyed by identity fields and can exist before a user is activated. Administrative reviewer and updater links are listed in the model inventory or schemas and omitted from the diagram for readability.

## Index and storage decisions

- Unique indexes enforce user email and string-valued enrollment numbers. Enrollment reservations use unique email and enrollment indexes. OTP records use a unique compound index on email and purpose.
- TTL indexes support expiry on OTP records, enrollment reservations, refresh sessions and pending alumni verification links. Request handlers also check expiry because TTL deletion is asynchronous.
- Conversation indexes support lookups in both directions. Publication indexes support notice audience and expiry, academic scope and activity, and published campus locations.
- Listing and note text indexes support search. Campus issues index owner and creation time and use a partial unique index on the owner and submission key for evidence submission.
- Cloudinary holds managed media. MongoDB stores references, lifecycle state and validated metadata. Favorites and bookmarks use User reference arrays.
- Production readiness verifies required schema indexes. Index provisioning and legacy reconciliation are controlled operator tasks documented in [AWS operations](../ops/aws-demo/README.md).
