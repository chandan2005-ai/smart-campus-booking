# Smart Campus Resource Booking System

A React + Vite frontend, Express REST API, and MySQL database for campus resource reservations. This version adds role-based authentication, Student/Faculty self-registration, Admin account approval, secure sessions, password recovery, secure permission-letter uploads, Admin booking approvals, profile pages, resource classification, and booking ownership checks.

## 1. Requirements

- Node.js 18 or newer and npm
- MySQL 8.0+ (or a compatible MySQL server)
- MySQL Workbench (optional, for GUI database setup)

## 2. Database setup in MySQL Workbench

1. Start the MySQL server and open MySQL Workbench.
2. Connect to your local MySQL instance.
3. Open `database/schema.sql` using **File → Open SQL Script**.
4. Execute the whole script (lightning bolt icon). It creates `smart_campus`, safely adds missing authentication columns, and creates the session, reset-token, and approval-history tables.
5. The script is re-runnable and does **not** drop tables or existing records. Existing resources and bookings are preserved. It seeds resource rows only when the resource name does not already exist. It also adds the booking approval/document tables, converts resource categories to extensible text, and expands booking statuses while preserving existing Confirmed bookings.
6. The requested shared facilities are seeded with location/capacity marked as not yet configured. An Admin must enter actual campus location and capacity values in Resource Management before enabling those facilities; the backend blocks activation if capacity is zero or the placeholder location remains. Existing AIB rooms must be assigned the **AIB department room** classification in that screen before Faculty use them. If upgrading an existing database without rerunning the full schema, run `database/migration_booking_approval.sql` after backing up the database.

For an existing installation, take a database backup first. You can also run `database/migration_auth_approval.sql` after selecting the existing `smart_campus` database. Do not run the old destructive version of `schema.sql` from earlier project copies.

### Legacy accounts

The original sample users did not have passwords. The migration leaves their `password_hash` as `NULL` and marks newly added `account_status` values as `Pending`; it does not set a shared/default password. An administrator can review their status. Once an existing account is approved, the owner can use **Forgot password** to establish a password, provided SMTP is configured.

## 3. Configure the backend

Open a terminal in `backend/` and create your environment file:

**Windows PowerShell**

```powershell
Copy-Item .env.example .env
```

**macOS / Linux**

```bash
cp .env.example .env
```

Edit `backend/.env` and set `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, and `DB_NAME`. Never commit `.env` or share it publicly.

Install backend dependencies:

```bash
npm install
```

### Create the first Admin securely

Set `ADMIN_NAME`, `ADMIN_EMAIL`, and `ADMIN_PASSWORD` in `backend/.env`. Use a unique institutional administrator email and a strong password with at least 10 characters, uppercase, lowercase, and a number. Then run:

```bash
npm run admin:init
```

The script creates the Admin record, or securely updates the password of an existing Admin record with the same email. It refuses to convert a Student or Faculty record into an Admin. The password is hashed with bcrypt and is never printed. Remove or change the bootstrap `ADMIN_PASSWORD` value after initialization.

Start the API:

```bash
npm run dev
```

The API listens at `http://localhost:5000`. Check `http://localhost:5000/api/health` for the database connection status.

## 4. Configure and run the frontend

Open a second terminal in `frontend/`:

```bash
npm install
npm run dev
```

Open `http://localhost:5173`. The Vite development server proxies `/api` requests to the Express backend.

For a production frontend build:

```bash
npm run build
```

Deploy the frontend and backend over HTTPS. Set `NODE_ENV=production`, `COOKIE_SECURE=true`, `FRONTEND_ORIGIN` to the exact frontend origin(s), and `FRONTEND_URL` to the public frontend URL. Keep frontend and backend on the same site when using the default `SameSite=Lax` session cookie policy.

## 5. Password recovery email (optional)

Forgot Password uses one-time random reset tokens. Only a SHA-256 hash of each token is stored, tokens expire after 30 minutes, and successful password reset revokes existing sessions. To enable email delivery, configure `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASSWORD`, and `SMTP_FROM` in `backend/.env`. Without SMTP configuration, the UI explains that users must contact the campus administrator.

## 6. Roles and permissions

- **Admin:** account approvals, booking approvals, permission-document review/download, resource management/classification, approval history, profile, and all booking records.
- **Student:** must upload an HOD letter (PDF, PNG, or DOCX) for every booking.
- **Faculty:** must upload a Principal letter for shared campus facilities; Faculty bookings of AIB department rooms do not require a Principal letter. All bookings remain Pending until Admin approval.
- **Student / Faculty:** access only after account approval; view resources, create requests, see their own booking status/rejection reason, and cancel their Pending or Confirmed bookings.
- Public registration only accepts Student or Faculty. Admin accounts are created using the initialization script.

The booking stores the resource classification and required authority as a submission-time policy snapshot, so later resource edits do not silently alter an existing request's permission requirement. The backend resolves the booking owner from the authenticated MySQL session. The frontend does not send a trusted user ID. All restricted API routes check session and role/status on the server.

## 7. API overview

| Method | Endpoint | Access |
|---|---|---|
| POST | `/api/auth/register` | Public Student/Faculty registration |
| POST | `/api/auth/login` | Public |
| GET | `/api/auth/me` | Authenticated |
| POST | `/api/auth/logout` | Authenticated |
| POST | `/api/auth/forgot-password` | Public, rate-limited |
| POST | `/api/auth/reset-password` | One-time reset token |
| GET | `/api/admin/dashboard` | Admin |
| GET | `/api/admin/users` | Admin |
| GET | `/api/admin/users/:id` | Admin |
| PATCH | `/api/admin/users/:id/status` | Admin |
| GET | `/api/admin/approval-history` | Admin |
| GET | `/api/resources` | Approved users |
| GET | `/api/resources/:id/bookings?date=YYYY-MM-DD` | Approved users |
| GET | `/api/bookings` | Admin all / Student or Faculty own |
| POST | `/api/bookings` | Approved Student/Faculty; multipart/form-data with required permissionLetter file |
| PATCH | `/api/bookings/:id/cancel` | Owner or Admin |
| GET | `/api/admin/bookings` | Admin |
| GET | `/api/admin/bookings/:id/permission-document` | Admin |
| GET | `/api/bookings/:id/permission-document` | Booking owner or Admin |
| PATCH | `/api/admin/bookings/:id/approve` | Admin |
| PATCH | `/api/admin/bookings/:id/reject` | Admin |
| POST/PATCH | `/api/admin/resources` / `/api/admin/resources/:id` | Admin |

State-changing API requests require the `X-CSRF-Protection: 1` header and are restricted to configured origins. Authentication uses an HTTP-only, SameSite=Lax cookie. Passwords use bcrypt hashes; SQL inputs are parameterized.

## 8. Test checklist

Run the built-in backend checks from `backend/` with `npm run test:policy` and `npm run test:files`. After database configuration and Admin initialization:

1. Register a Student. Confirm the account is Pending and cannot log in.
2. Register a Faculty member. Confirm the account is Pending and cannot log in.
3. Sign in as Admin and verify dashboard totals and Pending filter.
4. Approve each account; confirm the user can now sign in.
5. Reject or suspend an approved account; confirm subsequent requests and existing sessions are rejected.
6. Try opening the Admin dashboard as Student/Faculty and try calling Admin APIs; both must be denied.
7. Book any resource as Student without a file; submission must be blocked. Repeat with valid HOD PDF, PNG, and DOCX uploads.
8. Test invalid, corrupted, oversized, and renamed/unsupported uploads. These must be rejected by the backend.
9. Book a shared facility as Faculty without a file; submission must be blocked. Repeat with a Principal PDF, PNG, and DOCX.
10. Classify one resource as an AIB department room in Admin → Resource management. Faculty booking that room must not require a Principal letter, but the request must remain Pending. Student booking that room still requires an HOD letter.
11. Confirm every booking is Pending after submission. Review/download the document as Admin and test Approve and Reject; rejection must require and display a reason.
12. Attempt two overlapping Pending/Confirmed reservations; the second must be blocked. Confirm rejection/cancellation releases the slot.
13. Verify users can download only their own permission letters and Admin can download documents for review.
14. Verify Admin, Student, and Faculty profile pages; confirm the sidebar has no Logout/Sign out item and the top account bar still signs out. Test mobile navigation.
15. Inspect the page footer; it displays only `Smart Campus Resource Booking System`.

## 9. Permission documents and storage

Permission letters are stored under `backend/private_uploads/permission-letters/`, outside any public static directory. The application uses random server-generated storage names and saves the original name, detected file type, size, owner, booking, and required authority in MySQL. The backend inspects PDF signatures and end markers, validates PNG chunk structure and CRCs, and inspects the DOCX ZIP central directory and required Office XML package parts; approval repeats the stored-file integrity checks. The default upload limit is 10 MB and can be changed with `PERMISSION_UPLOAD_MAX_BYTES` in the backend. To keep the browser-side limit aligned, set the matching `VITE_PERMISSION_UPLOAD_MAX_BYTES` in the frontend environment. Ensure this private folder is backed up and access-restricted in production. The `multer` package is used for multipart upload handling.

## 10. Notes and limitations

- Static JavaScript/JSX parsing, permission-policy tests, and permission-file validation tests are included in the implementation report. The production Vite build and end-to-end MySQL tests still need to be run on a machine with dependencies installed and a configured MySQL server. Follow the checklist above after importing the schema.
- The lightweight login rate limiter is process-local. For a multi-instance production deployment, replace it with a shared store such as Redis and configure proxy trust explicitly.
- Schedule periodic cleanup of expired rows in `user_sessions` and `password_reset_tokens`; expired sessions are already rejected at authentication time.
