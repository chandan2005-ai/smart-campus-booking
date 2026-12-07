# Smart Campus Upgrade — Implementation and Verification Report

## Implemented in this package

- Centralized server-side permission policy: Students require HOD letters for every resource; Faculty require Principal letters for shared campus facilities; Faculty booking AIB department rooms do not require a Principal letter.
- New bookings are created as `Pending`; Pending and Confirmed bookings reserve slots. Rejected and Cancelled bookings release slots.
- Multipart permission-letter upload for PDF, PNG, and DOCX only, with a 10 MB default limit, PDF signature/end-marker, PNG chunk/CRC, and DOCX ZIP/Office XML package checks, randomized server filenames, private storage, and MySQL metadata.
- Admin-only booking queue, permission-letter download, approve/reject endpoints, rejection reasons, and booking decision history. The queue verifies pending documents server-side before enabling the Approve control.
- Backend approval rechecks the booking-time permission policy snapshot, stored file availability, detected format, MIME metadata, and file size/integrity before confirming.
- Profile page for Admin, Student, and Faculty.
- Responsive sidebar with role-specific navigation. Sign out is in the top account bar and is not in the sidebar.
- Admin resource management for adding resources and changing resource classification, availability, category, location, and capacity.
- Requested shared campus facilities seeded as unavailable with location/capacity marked unconfigured, pending entry of real campus data by an Admin.
- Safe schema/migration changes preserving existing bookings and retaining old Confirmed statuses.

## Checks completed in this environment

| Check | Result |
|---|---|
| `node --check` on backend JavaScript files | Passed |
| TypeScript parser transpile/parse on frontend `.js` and `.jsx` files | Passed |
| Permission-policy matrix test (`node backend/tests/permissionPolicy.test.js`) | Passed — 6 assertions |
| Permission-file validation test (`node backend/tests/permissionFileValidation.test.js`) | Passed — 7 assertions |
| CSS brace/delimiter sanity check | Passed |
| File-validation fixtures (valid and malformed PDF/PNG/DOCX plus unsupported extension) | Passed — valid fixtures accepted; malformed/unsupported fixtures rejected |
| MySQL schema execution | Not run — no MySQL client/server configured |
| Vite production build | Not run — frontend dependencies are not installed in this environment |
| Full HTTP/upload/database integration tests | Not run — requires installed dependencies and configured MySQL |

## Before deployment

1. Back up the existing MySQL database.
2. Run `database/schema.sql` for a new installation or `database/migration_booking_approval.sql` for an existing installation that already has the original auth schema.
3. Install backend and frontend dependencies with `npm install` in each folder.
4. Configure `backend/.env`, create the Admin, and run the backend/frontend.
5. In Admin → Resource management, set actual locations/capacities and enable shared campus facilities. Assign existing AIB rooms the `AIB department room` classification. New resources default to shared-facility classification unless explicitly changed.
6. Run the complete manual test checklist in `README.md`, including PDF, PNG, DOCX, corrupt-file, access-control, overlap, approval, and rejection cases.

The static checks do not establish that the application has passed a live database integration test or production build. Do not deploy until those checks pass in the target environment.
