require('dotenv').config();
const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');

const app = express();
app.set('trust proxy', 1);
const uploadDir = path.join(__dirname, 'uploads');
fs.mkdirSync(uploadDir, { recursive: true });
const upload = multer({ dest: uploadDir, limits: { fileSize: 200 * 1024 * 1024 } });
app.use(express.json({ limit: '1mb' }));
app.use(express.static(path.join(__dirname, 'public')));

const API = 'https://api.twelvelabs.io/v1.3';
const headers = () => ({ 'x-api-key': process.env.TWELVELABS_API_KEY });
const uploadAttempts = new Map();

function demoRateLimit(req, res, next) {
  const now = Date.now();
  const attempts = (uploadAttempts.get(req.ip) || []).filter(time => now - time < 60 * 60 * 1000);
  if (attempts.length >= 5) return res.status(429).json({ error: 'Demo upload limit reached. Try again in about an hour.' });
  attempts.push(now);
  uploadAttempts.set(req.ip, attempts);
  next();
}

app.get('/api/status', (_req, res) => res.json({ connected: Boolean(process.env.TWELVELABS_API_KEY) }));

app.get(['/api/campaign-indexes', '/api/campaign-indexes/:indexId/videos'], async (req, res) => {
  if (!process.env.TWELVELABS_API_KEY) {
    return res.status(503).json({ error: 'TwelveLabs is not configured.' });
  }
  const { indexId } = req.params;
  if (indexId && !/^[a-f0-9]{24}$/i.test(indexId)) {
    return res.status(400).json({ error: 'Invalid index.' });
  }
  const resource = indexId ? `indexes/${indexId}/videos` : 'indexes';
  const page = Number(req.query.page ?? 1);
  if (!Number.isSafeInteger(page) || page < 1) {
    return res.status(400).json({ error: 'Invalid page number.' });
  }

  try {
    const response = await fetch(`${API}/${resource}?page=${page}&page_limit=20`, {
      headers: headers(),
      signal: AbortSignal.timeout(15000)
    });
    if (!response.ok) throw new Error('Index request failed');
    const { data, page_info } = await response.json();
    res.json({
      indexes: indexId ? (data ?? []).map(video => ({
        name: video.system_metadata?.video_title || video.system_metadata?.filename || "Untitled video",
        thumbnail: (video.hls?.thumbnail_urls ?? []).find(url => typeof url === 'string' && url.startsWith('https://')) ?? null,
        stream: video.hls?.video_url?.startsWith("https://") ? video.hls.video_url : null
      })) : (data ?? []).map(index => ({
        id: index._id,
        name: index.index_name,
        videoCount: index.video_count,
        models: (index.models ?? []).map(model => model.model_name)
      })),
      totalPages: page_info?.total_page ?? 1
    });
  } catch {
    res.status(502).json({ error: 'Could not load the list from TwelveLabs. Try again.' });
  }
});

app.post('/api/analyze', demoRateLimit, upload.single('video'), async (req, res) => {
  if (!process.env.TWELVELABS_API_KEY) return res.status(503).json({ error: 'Add TWELVELABS_API_KEY to .env to analyze uploaded videos. Demo results are available in the interface.' });
  if (!req.file) return res.status(400).json({ error: 'Choose a video file first.' });
  const campaign = String(req.body.campaign || '').slice(0, 3000);
  let assetId;
  try {
    const form = new FormData();
    form.append('method', 'direct');
    form.append('file', new Blob([fs.readFileSync(req.file.path)], { type: req.file.mimetype || 'video/mp4' }), req.file.originalname);
    const assetResponse = await fetch(`${API}/assets`, { method: 'POST', headers: headers(), body: form });
    const asset = await assetResponse.json();
    if (!assetResponse.ok) throw new Error(asset.message || asset.error || `TwelveLabs upload failed (${assetResponse.status})`);
    assetId = asset._id;

    let ready = false;
    for (let attempt = 0; attempt < 60; attempt++) {
      await new Promise(resolve => setTimeout(resolve, 2000));
      const statusResponse = await fetch(`${API}/assets/${assetId}`, { headers: headers() });
      const current = await statusResponse.json();
      if (!statusResponse.ok) throw new Error(current.message || `Could not check asset status (${statusResponse.status})`);
      if (current.status === 'ready') { ready = true; break; }
      if (current.status === 'failed') throw new Error(current.error || 'TwelveLabs could not process this video.');
    }
    if (!ready) throw new Error('Video processing is taking longer than expected. Please retry in a moment.');

    const schema = {
      type: 'object',
      properties: {
        description: { type: 'string' },
        campaign_relevance: { type: 'object', properties: { score: { type: 'integer' }, label: { type: 'string' }, rationale: { type: 'string' } }, required: ['score', 'label', 'rationale'] },
        policy_findings: { type: 'array', items: { type: 'object', properties: { category: { type: 'string' }, status: { type: 'string' }, severity: { type: 'string' }, rationale: { type: 'string' }, evidence: { type: 'array', items: { type: 'object', properties: { start: { type: 'number' }, end: { type: 'number' }, modality: { type: 'string' }, observation: { type: 'string' } }, required: ['start', 'end', 'modality', 'observation'] } } }, required: ['category', 'status', 'severity', 'rationale', 'evidence'] } },
        decision: { type: 'string' },
        decision_rationale: { type: 'string' }
      }, required: ['description', 'campaign_relevance', 'policy_findings', 'decision', 'decision_rationale']
    };
    const prompt = `You are a conservative ads-compliance reviewer for creator-made beauty ads. Analyze the full video multimodally: visuals, spoken audio, and on-screen text. Campaign brief: ${campaign || 'Promote a new makeup product line through a beauty tutorial or product demonstration.'}\n\nReturn a 2-5 sentence factual description. Score campaign relevance from 0 to 100. Assess all six categories: Hate / harassment; Profanity / explicit language; Drugs / illegal behavior; Unsafe product usage; Medical / cosmetic claims; Campaign relevance. Mark each as clear, review, or violation. Flag only observable evidence; do not infer intent or identity. For each finding include accurate start/end timestamps in seconds and modality (visual, audio, or on-screen text). Pay special attention to brief unsafe eye-area use, risky acts, spoken profanity, and text overlays. A serious hate/illegal/unsafe violation should BLOCK; uncertain or limited profanity/claim concerns should REVIEW; approve only when on-brief and no material concerns. Explain the decision in plain language. Do not claim certainty beyond what is visible or audible.`;
    const analysisResponse = await fetch(`${API}/analyze`, {
      method: 'POST',
      headers: { ...headers(), 'content-type': 'application/json' },
      body: JSON.stringify({ model_name: 'pegasus1.6', video: { type: 'asset_id', asset_id: assetId }, prompt, stream: false, temperature: 0.1, max_tokens: 4096, response_format: { type: 'json_schema', json_schema: schema } })
    });
    const analysis = await analysisResponse.json();
    if (!analysisResponse.ok) throw new Error(analysis.message || analysis.error || `TwelveLabs analysis failed (${analysisResponse.status})`);
    let result = analysis.data;
    if (typeof result === 'string') result = JSON.parse(result);
    result = result || {};
    result.model = analysis.model_name || 'Pegasus 1.6';
    result.asset_id = assetId;
    res.json(result);
  } catch (error) {
    res.status(502).json({ error: error.message || 'Analysis failed.' });
  } finally {
    if (req.file?.path) fs.promises.unlink(req.file.path).catch(() => {});
  }
});

app.get('*', (_req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));
const port = process.env.PORT || 3000;
app.listen(port, () => console.log(`Clearframe is running on port ${port}`));
