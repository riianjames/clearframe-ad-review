const byId = id => document.getElementById(id);
const form = byId('submit');
const filesInput = byId('files');
const indexSelect = byId('indexes');
const player = byId('player');
let source = 'files';
let media;
let rows = [];
let selected;
let criteria = '';
let running = false;
let lookup;
const decisions = new Map();
const localVideos = new Map();

async function getJson(url, options) {
  const response = await fetch(url, options);
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || `Request failed (HTTP ${response.status}).`);
  return result;
}

function item(tag, value, parent) {
  const node = document.createElement(tag);
  node.textContent = value;
  parent.append(node);
  return node;
}

async function listVideos() {
  lookup?.abort();
  lookup = new AbortController();
  const { signal } = lookup;
  const list = byId('index-videos');
  list.replaceChildren();
  if (!indexSelect.value) return;
  byId('index-note').textContent = 'Loading videos…';
  try {
    const { videos } = await getJson(`/api/campaign-indexes/${encodeURIComponent(indexSelect.value)}/videos`, { signal });
    if (signal.aborted) return;
    byId('index-note').textContent = `${videos.length} videos will be submitted.`;
    for (const video of videos) item('li', video.name, list);
  } catch (error) {
    if (!signal.aborted) byId('index-note').textContent = error.message;
  }
}

form.addEventListener('change', async event => {
  if (event.target === indexSelect) return listVideos();
  if (event.target.name !== 'source') return;
  source = event.target.value;
  byId('file-source').hidden = source !== 'files';
  byId('index-source').hidden = source !== 'index';
  if (source !== 'index' || indexSelect.options.length) return;
  byId('index-note').textContent = 'Loading TwelveLabs indexes…';
  try {
    const { indexes } = await getJson('/api/campaign-indexes');
    indexSelect.add(new Option('Select an index', ''));
    for (const index of indexes) indexSelect.add(new Option(index.name, index.id));
    byId('index-note').textContent = indexes.length ? '' : 'No indexes are available.';
  } catch (error) {
    byId('index-note').textContent = error.message;
  }
});

function resetPlayer() {
  media?.destroy();
  media = null;
  player.pause();
  player.removeAttribute('src');
  player.load();
  player.hidden = true;
}

function openVideo(row) {
  selected = row.id;
  resetPlayer();
  byId('inspection').hidden = false;
  byId('video-title').textContent = row.name;
  byId('playback').textContent = '';
  const local = localVideos.get(row.id);
  if (local || row.stream) {
    player.hidden = false;
    if (local || player.canPlayType('application/vnd.apple.mpegurl')) {
      player.src = local || row.stream;
    } else if (window.Hls?.isSupported()) {
      media = new window.Hls();
      media.on(window.Hls.Events.ERROR, (_event, data) => {
        if (data.fatal) byId('playback').textContent = 'Could not load the video stream.';
      });
      media.loadSource(row.stream);
      media.attachMedia(player);
    } else {
      player.hidden = true;
      byId('playback').textContent = 'This browser cannot play the index stream.';
    }
  } else {
    byId('playback').textContent = 'No playback stream is available for this video.';
  }
  renderAnalysis(row);
  renderQueue();
}

function formatTime(seconds) {
  const t = Math.max(0, Math.floor(Number(seconds) || 0));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
}

function renderAnalysis(row) {
  const panel = byId('analysis');
  panel.replaceChildren();
  byId('decisions').hidden = !row.result;
  if (!row.result) {
    item('p', row.error || 'TwelveLabs analysis pending.', panel);
    return;
  }
  const result = row.result;
  item('h4', `TwelveLabs recommendation: ${result.decision}`, panel);
  item('p', result.decision_rationale, panel);
  item('p', result.description, panel);
  const relevance = result.campaign_relevance;
  if (relevance) item('p', `Campaign match: ${relevance.score}% · ${relevance.label}. ${relevance.rationale}`, panel);
  for (const finding of result.policy_findings) {
    const block = item('article', '', panel);
    if (finding.status !== 'clear') block.className = 'flag';
    item('strong', `${finding.category} · ${finding.status}`, block);
    item('p', finding.rationale, block);
    for (const evidence of finding.evidence ?? []) {
      const line = item('p', '', block);
      const seek = item('button', `${formatTime(evidence.start)}–${formatTime(evidence.end)}`, line);
      seek.disabled = player.hidden;
      seek.addEventListener('click', () => {
        player.currentTime = Math.max(0, Number(evidence.start) || 0);
        void player.play().catch(() => {});
        player.scrollIntoView({ block: 'nearest' });
      });
      line.append(document.createTextNode(`${evidence.modality}: ${evidence.observation}`));
    }
  }
  const saved = decisions.get(row.id);
  byId('review-note').value = saved?.note ?? '';
  byId('decision').textContent = saved ? `Final decision: ${saved.decision}` : 'Awaiting human decision.';
}

function renderQueue() {
  const queue = byId('queue');
  queue.replaceChildren();
  for (const row of rows) {
    const li = item('li', '', queue);
    const status = decisions.get(row.id)?.decision || (row.result ? `Awaiting decision · AI: ${row.result.decision}` : row.status);
    const button = item('button', `${row.name} · ${status}`, li);
    button.setAttribute('aria-pressed', String(selected === row.id));
    button.addEventListener('click', () => openVideo(row));
  }
}

function decide(decision) {
  const row = rows.find(video => video.id === selected);
  if (!row?.result) return;
  decisions.set(row.id, { decision, note: byId('review-note').value.trim(), decidedAt: new Date().toISOString() });
  byId('decision').textContent = `Final decision: ${decision}`;
  renderQueue();
}
byId('approve').onclick = () => decide('Approved for publishing');
byId('reject').onclick = () => decide('Rejected');
byId('export').onclick = () => {
  const report = { criteria, videos: rows.map(({ stream, thumbnail, ...row }) => ({ ...row, humanDecision: decisions.get(row.id) ?? null })) };
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' }));
  link.download = 'clearframe-review.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
};

async function followReview(reviewId) {
  for (;;) {
    let job;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        job = await getJson(`/api/index-reviews/${encodeURIComponent(reviewId)}`, { cache: 'no-store' });
        break;
      } catch (error) {
        if (attempt === 2) throw error;
        await new Promise(resolve => setTimeout(resolve, 3000));
      }
    }
    const old = rows.find(row => row.id === selected);
    rows = job.rows;
    const reviewed = rows.filter(row => row.status === 'complete').length;
    const failed = rows.filter(row => row.status === 'failed').length;
    byId('progress').textContent = `${reviewed} of ${rows.length} analyzed${failed ? ` · ${failed} failed` : ''}${job.done ? '' : ' · Analysis in progress'}`;
    renderQueue();
    const active = rows.find(row => row.id === selected);
    if (active && old?.status !== active.status) renderAnalysis(active);
    if (job.done) return;
    await new Promise(resolve => setTimeout(resolve, 3000));
  }
}

form.addEventListener('submit', async event => {
  event.preventDefault();
  if (running) return;
  const prompt = byId('criteria').value.trim();
  const files = Array.from(filesInput.files);
  const index = indexSelect.value;
  const uploaded = source === 'files';
  const status = byId('intake-status');
  if (!prompt || (uploaded ? !files.length : !index)) {
    status.textContent = 'Choose a video source and enter review criteria.';
    return;
  }
  if (uploaded && (files.length > 10 || files.some(file => file.size > 200 * 1024 * 1024))) {
    status.textContent = 'Choose up to 10 files, each no larger than 200 MB.';
    return;
  }

  running = true;
  byId('start').disabled = true;
  status.textContent = uploaded ? 'Uploading videos…' : 'Submitting index…';
  let started = false;
  try {
    const body = new FormData();
    body.set('campaign', prompt);
    for (const file of files) body.append('videos', file);
    const job = uploaded
      ? await getJson('/api/reviews/uploads', { method: 'POST', body })
      : await getJson(`/api/campaign-indexes/${encodeURIComponent(index)}/reviews`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ campaign: prompt }) });
    started = true;
    criteria = prompt;
    rows = job.rows;
    selected = undefined;
    decisions.clear();
    resetPlayer();
    for (const url of localVideos.values()) URL.revokeObjectURL(url);
    localVideos.clear();
    if (uploaded) rows.forEach((row, i) => localVideos.set(row.id, URL.createObjectURL(files[i])));
    byId('inspection').hidden = true;
    byId('results').hidden = false;
    status.textContent = '';
    byId('progress').textContent = 'Analysis queued.';
    renderQueue();
    await followReview(job.reviewId);
  } catch (error) {
    (started ? byId('progress') : status).textContent = error.message;
  } finally {
    running = false;
    byId('start').disabled = false;
  }
});

getJson('/api/status').then(({ connected }) => {
  byId('connection').textContent = connected ? 'TwelveLabs configured' : 'TwelveLabs key missing';
}).catch(() => { byId('connection').textContent = 'Service unavailable'; });
