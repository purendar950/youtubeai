require("dotenv").config();

const express = require("express");
const cors = require("cors");
const fs = require("fs/promises");
const path = require("path");
const { google } = require("googleapis");

const app = express();
const PORT = process.env.PORT || 3000;
const CACHE_DIR = path.join(__dirname, "cache");

app.use(express.json());
app.use(cors({ origin: process.env.ALLOWED_ORIGIN || "*" }));
app.use(express.static(path.join(__dirname, "public")));

function requireEnv(name) {
  if (!process.env[name]) throw new Error(`Missing environment variable: ${name}`);
  return process.env[name];
}

let youtube = null;
function getYouTubeClient() {
  if (youtube) return youtube;
  const oauth2Client = new google.auth.OAuth2(
    requireEnv("GOOGLE_CLIENT_ID"),
    requireEnv("GOOGLE_CLIENT_SECRET"),
    requireEnv("GOOGLE_REDIRECT_URI")
  );
  oauth2Client.setCredentials({ refresh_token: requireEnv("GOOGLE_REFRESH_TOKEN") });
  youtube = google.youtube({ version: "v3", auth: oauth2Client });
  return youtube;
}

function cleanVideoId(input) {
  if (!input) return null;
  const value = String(input).trim();
  if (/^[a-zA-Z0-9_-]{11}$/.test(value)) return value;
  try {
    const url = new URL(value);
    if (url.hostname.includes("youtube.com")) {
      if (url.searchParams.get("v")) return url.searchParams.get("v");
      const shortsMatch = url.pathname.match(/\/shorts\/([a-zA-Z0-9_-]{11})/);
      if (shortsMatch) return shortsMatch[1];
      const embedMatch = url.pathname.match(/\/embed\/([a-zA-Z0-9_-]{11})/);
      if (embedMatch) return embedMatch[1];
    }
    if (url.hostname.includes("youtu.be")) {
      const id = url.pathname.replace("/", "").split("/")[0];
      if (/^[a-zA-Z0-9_-]{11}$/.test(id)) return id;
    }
  } catch { return null; }
  return null;
}

function srtToPlainText(srt) {
  return String(srt || "")
    .replace(/\r/g, "")
    .split("\n")
    .filter(line => {
      const t = line.trim();
      if (!t) return false;
      if (/^\d+$/.test(t)) return false;
      if (/^\d{2}:\d{2}:\d{2},\d{3}\s-->\s\d{2}:\d{2}:\d{2},\d{3}/.test(t)) return false;
      return true;
    })
    .join(" ")
    .replace(/<[^>]+>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

async function ensureCacheDir() { await fs.mkdir(CACHE_DIR, { recursive: true }); }
function safePart(value) { return String(value || "").replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 80); }
function getCachePath(videoId, lang, format) { return path.join(CACHE_DIR, `${safePart(videoId)}_${safePart(lang)}_${safePart(format)}.json`); }
async function readCache(videoId, lang, format) { try { return JSON.parse(await fs.readFile(getCachePath(videoId, lang, format), "utf8")); } catch { return null; } }
async function writeCache(videoId, lang, format, payload) { await ensureCacheDir(); await fs.writeFile(getCachePath(videoId, lang, format), JSON.stringify(payload, null, 2), "utf8"); }

async function getTranscriptFromYouTube(videoId, lang) {
  const yt = getYouTubeClient();
  const captionList = await yt.captions.list({ part: ["snippet"], videoId });
  const captions = captionList.data.items || [];
  if (!captions.length) {
    const error = new Error("No caption tracks found for this video, or your account is not allowed to access them.");
    error.statusCode = 404;
    throw error;
  }
  const selectedCaption = captions.find(c => c.snippet.language === lang) || captions.find(c => c.snippet.language && c.snippet.language.startsWith(lang)) || captions.find(c => c.snippet.trackKind === "standard") || captions[0];
  const captionResponse = await yt.captions.download({ id: selectedCaption.id, tfmt: "srt" }, { responseType: "text" });
  const srt = captionResponse.data;
  return { videoId, requestedLanguage: lang, actualLanguage: selectedCaption.snippet.language, captionName: selectedCaption.snippet.name || null, trackKind: selectedCaption.snippet.trackKind || null, srt, text: srtToPlainText(srt) };
}

app.get("/", (req, res) => res.json({ success: true, name: "YouTube Transcript API", status: "running", endpoints: { health: "/health", transcript: "/api/transcript?videoId=VIDEO_ID_OR_URL&lang=en&format=text" } }));
app.get("/health", (req, res) => res.json({ success: true, status: "ok", time: new Date().toISOString() }));

app.get("/api/transcript", async (req, res) => {
  const videoId = cleanVideoId(req.query.videoId || req.query.url);
  const lang = req.query.lang || "en";
  const format = req.query.format || "text";
  const refresh = req.query.refresh === "true";
  if (!videoId) return res.status(400).json({ success: false, error: "Missing or invalid videoId. Send videoId=YOUTUBE_ID or videoId=YOUTUBE_URL." });
  if (!["text", "srt", "json"].includes(format)) return res.status(400).json({ success: false, error: "Invalid format. Use text, srt, or json." });
  try {
    if (!refresh) {
      const cached = await readCache(videoId, lang, format);
      if (cached) return res.json({ success: true, cached: true, ...cached });
    }
    const transcript = await getTranscriptFromYouTube(videoId, lang);
    let payload;
    if (format === "srt") payload = { videoId, language: transcript.actualLanguage, transcript: transcript.srt };
    else if (format === "json") payload = transcript;
    else payload = { videoId, language: transcript.actualLanguage, transcript: transcript.text };
    await writeCache(videoId, lang, format, payload);
    res.json({ success: true, cached: false, ...payload });
  } catch (error) {
    console.error("Transcript error:", error.response?.data || error.message);
    const message = error.response?.data?.error?.message || error.message || "Could not get transcript.";
    res.status(error.statusCode || error.response?.status || 500).json({ success: false, error: message, help: "Check that YouTube Data API is enabled, OAuth refresh token is valid, and captions are accessible for this video." });
  }
});

app.listen(PORT, () => console.log(`Transcript API running on port ${PORT}`));
