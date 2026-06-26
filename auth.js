require("dotenv").config();

const readline = require("readline");
const { google } = require("googleapis");

const required = ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET", "GOOGLE_REDIRECT_URI"];

for (const key of required) {
  if (!process.env[key]) {
    console.error(`Missing ${key}. Add it to your .env file first.`);
    process.exit(1);
  }
}

const oauth2Client = new google.auth.OAuth2(
  process.env.GOOGLE_CLIENT_ID,
  process.env.GOOGLE_CLIENT_SECRET,
  process.env.GOOGLE_REDIRECT_URI
);

const scopes = ["https://www.googleapis.com/auth/youtube.force-ssl"];

const authUrl = oauth2Client.generateAuthUrl({
  access_type: "offline",
  prompt: "consent",
  scope: scopes
});

console.log("\nOpen this URL in your browser:\n");
console.log(authUrl);

const rl = readline.createInterface({ input: process.stdin, output: process.stdout });

rl.question("\nPaste the code from Google here: ", async code => {
  try {
    const { tokens } = await oauth2Client.getToken(code.trim());
    console.log("\nYour refresh token:\n");
    console.log(tokens.refresh_token || "No refresh token returned. Try again with prompt=consent or remove previous app access from your Google account.");
    console.log("\nCopy this token and paste it into GOOGLE_REFRESH_TOKEN in your .env file and Render environment variables.");
  } catch (error) {
    console.error("Failed to get token:", error.response?.data || error.message);
  } finally {
    rl.close();
  }
});
