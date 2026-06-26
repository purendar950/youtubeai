# YouTube Transcript API

Render-ready Node.js API for getting YouTube captions/transcripts through the official YouTube Data API with OAuth.

Important: This is not a bypass system. It works only when captions are available and your OAuth account is allowed to access/download them.

## Local setup

Run:

```bash
npm install
cp .env.example .env
```

Fill `.env` with your Google Client ID, Client Secret, and refresh token.

## Google Cloud setup

1. Open Google Cloud Console.
2. Create/select a project.
3. Enable `YouTube Data API v3`.
4. Go to `APIs & Services > OAuth consent screen`.
5. Use `External` for normal Gmail accounts.
6. Add this scope:

```text
https://www.googleapis.com/auth/youtube.force-ssl
```

7. Go to `Credentials > Create Credentials > OAuth client ID`.
8. Choose `Web application`.
9. Add authorized redirect URI:

```text
http://localhost:3000/oauth2callback
```

10. Copy Client ID and Client Secret into `.env`.

## Generate refresh token

```bash
npm run auth
```

Open the printed URL, allow access, paste the returned code in terminal, then copy the refresh token into `.env`.

## Run locally

```bash
npm start
```

Open `http://localhost:3000`

Test API:

```text
http://localhost:3000/api/transcript?videoId=VIDEO_ID&lang=en&format=text
```

## Deploy on Render

1. Push this folder to GitHub.
2. Go to Render.
3. Click `New + > Web Service`.
4. Connect your GitHub repo.
5. Use:

```text
Runtime: Node
Build Command: npm install
Start Command: npm start
```

6. Add Render environment variables:

```env
GOOGLE_CLIENT_ID=your_google_client_id
GOOGLE_CLIENT_SECRET=your_google_client_secret
GOOGLE_REDIRECT_URI=http://localhost:3000/oauth2callback
GOOGLE_REFRESH_TOKEN=your_refresh_token
ALLOWED_ORIGIN=*
```

Do not add `.env` to GitHub.

## Live API usage

```text
https://your-service-name.onrender.com/api/transcript?videoId=VIDEO_ID&lang=en&format=text
```

## Common errors

- `invalid_grant`: Refresh token expired/wrong. Run `npm run auth` again and update Render environment variable.
- `No caption tracks found`: Video has no captions or OAuth account cannot access them.
- Render first request slow: Free Render services can sleep.
