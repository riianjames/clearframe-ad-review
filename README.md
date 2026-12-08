# Clearframe — video ad compliance review

A runnable prototype for the attached social-video ad safety brief. It provides a campaign brief, creator-video upload, a six-category review, a 2–5 sentence description, timestamped evidence, and an APPROVE / REVIEW / BLOCK recommendation.

## Run locally

Requires Node.js 18 or newer.

```bash
npm install
cp .env.example .env
# Add your TwelveLabs API key to .env
npm start
```

Open http://localhost:3000. Without an API key, use **Load sample review** to explore an illustrative result. Add `TWELVELABS_API_KEY` to `.env` to upload a video for live TwelveLabs analysis. The key remains on the server. Direct uploads are limited to 200 MB in this prototype. The public demo route allows up to five uploads per IP per hour.

## Review flow

1. Upload a creator video; the server sends it to TwelveLabs as an asset and waits for processing.
2. Pegasus 1.6 analyzes the video with a structured response request and the campaign brief.
3. The result includes a 2–5 sentence summary, campaign relevance score, policy categories, recommendation, and timestamped evidence by modality.
4. Reviewers inspect the recommendation and source moments before taking enforcement action. Evidence timestamps seek the browser-local video preview. Export saves the result as JSON.

The sample result is synthetic demonstration data. Automated detections and timestamps are recommendations and should be verified by a reviewer. This prototype does not include user accounts, persistent case storage, bulk intake, webhooks, or production privacy and retention controls.

## Implementation notes

- Node.js + Express server; API key is never sent to the browser.
- TwelveLabs API v1.3 asset upload followed by synchronous structured video analysis.
- The prototype sends the campaign's current free-text brief with the video. Policy thresholds are prompt-based in this first pass; reviewer overrides and versioned policy configuration are next steps.
- Render deployment uses a single Node web service (`npm ci`, `npm start`) with `TWELVELABS_API_KEY` configured as a private environment variable. No database is required for this demo.
- See TwelveLabs [Analyze videos and images](https://docs.twelvelabs.io/v1.3/docs/guides/analyze-videos-and-images) and [Create an asset](https://docs.twelvelabs.io/api-reference/upload-files/direct-uploads/create).
