# Connect the Smart Campus backend to the deployed Cloudflare Worker

This guide deploys the existing Express API to Render Free, connects it to a MySQL-compatible TiDB Cloud Starter database, and routes `/api/*` through the existing Cloudflare Worker. The browser continues to call same-origin `/api/...`, so the existing HTTP-only `SameSite=Lax` session cookie can remain first-party.

## A. Create the free MySQL-compatible database

1. Create a TiDB Cloud Starter instance: https://tidbcloud.com/ . Choose **MySQL-compatible** and a region close to the backend if possible.
2. In the instance's **Connect** panel, select the public connection and copy the host, port, user, and generated password. TiDB Cloud Starter normally uses port `4000` and requires TLS.
3. Open the TiDB SQL Editor and run the complete `database/schema_tidb.sql` file. This is a fresh-install schema; do not use it to overwrite a database that already contains real user or booking records.
4. Keep the connection details private. Do not commit them to Git or paste the password into chat.

## B. Deploy the existing Express API on Render

1. Push the updated project files to the GitHub repository.
2. In Render, select **New → Web Service**, connect the same GitHub repository, and select the branch `main`.
3. Set **Root Directory** to `backend`.
4. Set **Runtime** to Node; **Build Command** to `npm install`; **Start Command** to `npm start`; choose the **Free** instance for testing.
5. Add these environment variables in Render (use the real values copied from TiDB):

   - `NODE_ENV` = `production`
   - `COOKIE_SECURE` = `true`
   - `FRONTEND_ORIGIN` = `https://smart-campus-booking.smchandan51.workers.dev`
   - `FRONTEND_URL` = `https://smart-campus-booking.smchandan51.workers.dev`
   - `DB_HOST` = TiDB public host
   - `DB_PORT` = `4000`
   - `DB_USER` = TiDB user
   - `DB_PASSWORD` = TiDB password
   - `DB_NAME` = `smart_campus`
   - `DB_SSL` = `true`

6. Deploy. Copy the service's public URL, for example `https://your-api-name.onrender.com`.
7. Test `https://your-api-name.onrender.com/api/health`. The expected response is `{"status":"ok","database":"connected"}`. On a Free instance, the first request after idle may take about a minute while Render wakes the service.

## C. Connect the Cloudflare Worker proxy

1. In this project, edit `frontend/wrangler.jsonc`.
2. Replace `https://YOUR-RENDER-SERVICE.onrender.com` with the exact Render service URL (no trailing slash):

   ```jsonc
   "vars": {
     "API_ORIGIN": "https://your-api-name.onrender.com"
   }
   ```

3. Commit and push the changes. The Cloudflare Worker build root must remain `frontend`.
4. In Cloudflare Workers Builds, use **Build command** `npm run build` and **Deploy command** `npx wrangler deploy`. The new `frontend/wrangler.jsonc` config defines the Worker entrypoint and the `dist` static asset directory. There is no separate preview command needed.
5. After Cloudflare deploys, test `https://smart-campus-booking.smchandan51.workers.dev/api/health`. It should show the same healthy JSON response from Render/TiDB.

## D. Create the first Admin account

The project creates Admin accounts through the included script, not the public registration page.

1. On a trusted computer with Node.js installed, open a terminal in `backend/` and run `npm install`.
2. Create a local `backend/.env` (this file is ignored by Git) with the same TiDB `DB_HOST`, `DB_PORT=4000`, `DB_USER`, `DB_PASSWORD`, `DB_NAME=smart_campus`, and `DB_SSL=true` values, plus `ADMIN_NAME`, `ADMIN_EMAIL`, and a strong `ADMIN_PASSWORD` (minimum 10 characters, uppercase, lowercase, and a number).
3. Run `npm run admin:init`. This writes the Admin record to the remote TiDB database. Do not share the `.env` file or password.
4. Remove the bootstrap `ADMIN_PASSWORD` from the local `.env` after initialization.

## E. Verify login

1. Open `https://smart-campus-booking.smchandan51.workers.dev/api/health` and verify `status: ok` and `database: connected`.
2. Open the website, sign in with the Admin account, and approve the Student/Faculty accounts after registration.
3. Test login, refresh, `/api/auth/me`, logout, and login again. Browser DevTools → Network can show whether `/api/auth/login` returns a backend error.

## Important free-tier limitations

- Render Free web services sleep after 15 minutes without traffic and can take about a minute to wake. Their local filesystem is ephemeral. This backend currently stores permission-letter files on local disk, so **do not rely on permission-letter uploads surviving Render restarts yet**. The uploads/downloads need to be moved to private object storage such as Cloudflare R2 before using that feature for real records.
- TiDB Cloud Starter is MySQL-protocol compatible but does not support every MySQL feature, including stored procedures. This guide therefore adds `database/schema_tidb.sql`, a fresh-install version without stored procedures. Do not use it to migrate an existing live database.
- Free services are suitable for demos/testing, not a production service-level guarantee. Monitor your database free quota and service usage.
- Never put database credentials in frontend environment variables, `wrangler.jsonc`, source code, or Git. Put them only in Render's private environment settings and your untracked local `.env` file.
