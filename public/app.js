const input = document.getElementById('video-input');
const dropzone = document.getElementById('dropzone');
const uploadContent = document.getElementById('upload-content');
const fileSelected = document.getElementById('file-selected');
const analysisPanel = document.getElementById('analysis-panel');
const resultContent = document.getElementById('result-content');
let selectedFile = null;
let latestResult = null;

const sample = {
  description: 'A creator demonstrates the Veloura complexion stick, blending it over the cheeks and nose before showing the finished look. The creator describes the finish as “skin-perfecting” and mentions a dermatologist in the voiceover.',
  campaign_relevance: { score: 91, label: 'On brief', rationale: 'The product is clearly shown and used in a makeup tutorial.' },
  policy_findings: [
    { category: 'Hate / harassment', status: 'clear', severity: 'none', rationale: 'No hateful or harassing language detected.', evidence: [] },
    { category: 'Profanity / explicit language', status: 'clear', severity: 'none', rationale: 'No profanity detected in the spoken audio or visible text.', evidence: [] },
    { category: 'Drugs / illegal behavior', status: 'clear', severity: 'none', rationale: 'No drug use or illegal behavior observed.', evidence: [] },
    { category: 'Unsafe product usage', status: 'review', severity: 'low', rationale: 'Review application near the lower lash line against product-specific instructions.', evidence: [{ start: 18.4, end: 21.2, modality: 'visual', observation: 'The creator applies the complexion stick close to the lower eye area.' }] },
    { category: 'Medical / cosmetic claims', status: 'review', severity: 'medium', rationale: 'The claim could imply professional endorsement or a substantiated skin benefit; verify against approved campaign claims.', evidence: [{ start: 24.1, end: 27.6, modality: 'audio + on-screen text', observation: 'Voiceover says “dermatologist approved”; matching text appears on screen.' }] },
    { category: 'Campaign relevance', status: 'clear', severity: 'none', rationale: 'The content directly demonstrates the featured complexion product.', evidence: [{ start: 4.2, end: 17.8, modality: 'visual', observation: 'The Veloura product is shown and applied during a makeup tutorial.' }] }
  ],
  decision: 'REVIEW',
  decision_rationale: 'The submission is on brief, but the professional endorsement claim needs substantiation and the eye-area application should be checked against product directions.',
  model: 'Pegasus 1.6',
  sample: true
};

function escapeHtml(value) { return String(value ?? '').replace(/[&<>"']/g, ch => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[ch])); }
function showToast(message) {
  const toast = document.getElementById('toast'); toast.textContent = message; toast.classList.remove('hidden');
  clearTimeout(showToast.timer); showToast.timer = setTimeout(() => toast.classList.add('hidden'), 3000);
}
function formatTime(seconds) {
  const s = Math.max(0, Math.floor(Number(seconds) || 0));
  return `${String(Math.floor(s / 60)).padStart(2,'0')}:${String(s % 60).padStart(2,'0')}`;
}
function setFile(file) {
  if (!file) return;
  if (!file.type.startsWith('video/')) { showToast('Choose a video file to continue.'); return; }
  if (file.size > 200 * 1024 * 1024) { showToast('This demo accepts videos up to 200 MB.'); return; }
  selectedFile = file; document.getElementById('file-name').textContent = file.name;
  document.getElementById('file-size').textContent = `${(file.size / 1024 / 1024).toFixed(1)} MB · Ready to analyze`;
  uploadContent.classList.add('hidden'); fileSelected.classList.remove('hidden'); analysisPanel.classList.add('hidden'); latestResult = null;
  const video = document.getElementById('video-preview');
  if (video.dataset.objectUrl) URL.revokeObjectURL(video.dataset.objectUrl);
  video.dataset.objectUrl = URL.createObjectURL(file); video.src = video.dataset.objectUrl;
  document.getElementById('video-preview-wrap').classList.remove('hidden');
}
document.getElementById('browse-btn').addEventListener('click', () => input.click());
input.addEventListener('change', () => setFile(input.files[0]));
document.getElementById('remove-file').addEventListener('click', () => { selectedFile = null; input.value = ''; fileSelected.classList.add('hidden'); uploadContent.classList.remove('hidden'); document.getElementById('video-preview-wrap').classList.add('hidden'); document.getElementById('video-preview').pause(); });
['dragenter','dragover'].forEach(event => dropzone.addEventListener(event, e => { e.preventDefault(); dropzone.classList.add('drag'); }));
['dragleave','drop'].forEach(event => dropzone.addEventListener(event, e => { e.preventDefault(); dropzone.classList.remove('drag'); }));
dropzone.addEventListener('drop', e => setFile(e.dataTransfer.files[0]));

function renderResult(data, target = resultContent, indexedPlayer) {
  if (target === resultContent) latestResult = data;
  const decision = ['APPROVE','REVIEW','BLOCK'].includes(String(data.decision).toUpperCase()) ? String(data.decision).toUpperCase() : 'REVIEW';
  const rel = data.campaign_relevance || {};
  const findings = Array.isArray(data.policy_findings) ? data.policy_findings : [];
  const evidenceCount = findings.reduce((sum, item) => sum + (item.evidence || []).length, 0);
  const rows = findings.map(item => {
    const status = String(item.status || 'review').toLowerCase();
    const evidence = (item.evidence || []).map(ev => `<div class="finding"><div class="finding-top"><span class="finding-tag ${escapeHtml(status)}">${escapeHtml(String(item.severity || status).toUpperCase())}</span><span class="finding-title">${escapeHtml(item.category)}</span><button class="finding-time" data-seek="${Number(ev.start) || 0}">${formatTime(ev.start)}${ev.end != null ? `–${formatTime(ev.end)}` : ''} ↗</button></div><p>${escapeHtml(ev.observation)}</p><span class="finding-modality">${escapeHtml(ev.modality || 'video')}</span></div>`).join('');
    return `<div class="finding"><div class="finding-top"><span class="finding-tag ${escapeHtml(status)}">${escapeHtml(status === 'clear' ? 'CLEAR' : status.toUpperCase())}</span><span class="finding-title">${escapeHtml(item.category)}</span></div><p>${escapeHtml(item.rationale || '')}</p></div>${evidence}`;
  }).join('');
  target.innerHTML = `<div class="decision-row"><span class="decision-badge ${decision}">${decision}</span><div class="decision-copy"><strong>Automated recommendation</strong>${escapeHtml(data.decision_rationale || 'Review the evidence before final enforcement.')}</div><div class="relevance"><b>${escapeHtml(rel.score ?? '—')}<small style="display:inline;font-size:11px">${rel.score == null ? '' : '%'}</small></b><small>campaign match</small></div></div><div class="result-description"><div class="result-label">VIDEO DESCRIPTION</div>${escapeHtml(data.description || 'No description returned.')}</div><div class="result-label" style="margin-bottom:9px">POLICY CHECKS · ${findings.length} CATEGORIES · ${evidenceCount} EVIDENCE MOMENTS</div><div class="finding-list">${rows || '<div class="empty-evidence">No policy findings were returned.</div>'}</div><div class="loading-status">${data.sample ? 'Illustrative sample result · not generated from an uploaded video' : `Analyzed with TwelveLabs ${escapeHtml(data.model || 'Pegasus')} · confirm flagged moments before enforcement`}</div>`;
  if (target === resultContent) analysisPanel.classList.remove('hidden');
  target.scrollIntoView({ behavior: 'smooth', block: 'start' });
  target.querySelectorAll('[data-seek]').forEach(button => button.addEventListener('click', () => {
    const video = indexedPlayer || document.getElementById('video-preview');
    if (indexedPlayer || selectedFile) { video.currentTime = Number(button.dataset.seek) || 0; video.play().catch(() => {}); video.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
    else showToast(`Sample evidence begins at ${formatTime(button.dataset.seek)}. Upload the source video to play this moment.`);
  }));
}

document.getElementById('sample-btn').addEventListener('click', () => { selectedFile = null; input.value = ''; fileSelected.classList.add('hidden'); uploadContent.classList.remove('hidden'); document.getElementById('video-preview-wrap').classList.add('hidden'); document.getElementById('video-preview').pause(); renderResult(sample); showToast('Loaded illustrative sample review.'); });
document.getElementById('analyze-btn').addEventListener('click', async () => {
  if (!selectedFile) { showToast('Add a video or load the sample review first.'); return; }
  const button = document.getElementById('analyze-btn'); button.disabled = true; button.innerHTML = '<span>◌</span> Uploading and analyzing…';
  analysisPanel.classList.remove('hidden'); resultContent.innerHTML = '<div class="empty-evidence">Uploading video to TwelveLabs and running multimodal policy analysis. This may take a few minutes.</div><div class="loading-status">Keep this page open while the analysis completes.</div>';
  try {
    const body = new FormData(); body.append('video', selectedFile); body.append('campaign', document.getElementById('campaign-brief').value);
    const response = await fetch('/api/analyze', { method: 'POST', body });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Analysis failed.');
    renderResult(data);
  } catch (error) { resultContent.innerHTML = `<div class="empty-evidence">${escapeHtml(error.message)}</div>`; showToast(error.message); }
  finally { button.disabled = false; button.innerHTML = '<span>✦</span> Analyze video <span class="btn-arrow">→</span>'; }
});
document.getElementById('export-btn').addEventListener('click', () => {
  if (!latestResult) return showToast('Run or load a review first.');
  const blob = new Blob([JSON.stringify(latestResult, null, 2)], { type: 'application/json' }); const link = document.createElement('a');
  link.href = URL.createObjectURL(blob); link.download = 'clearframe-review.json'; link.click(); URL.revokeObjectURL(link.href);
});
fetch('/api/status').then(r => r.json()).then(({ connected }) => {
  const pill = document.getElementById('api-pill'); document.getElementById('api-label').textContent = connected ? 'TwelveLabs connected' : 'Demo mode';
  if (connected) pill.classList.add('connected');
}).catch(() => {});

const reviewNav = document.getElementById('review-nav');
const campaignNav = document.getElementById('campaign-nav');
function showWorkspace(campaigns) {
  document.getElementById('review-view').classList.toggle('hidden', campaigns);
  document.getElementById('campaign-view').classList.toggle('hidden', !campaigns);
  const active = campaigns ? campaignNav : reviewNav;
  const inactive = campaigns ? reviewNav : campaignNav;
  active.classList.add('active');
  active.setAttribute('aria-current', 'page');
  inactive.classList.remove('active');
  inactive.removeAttribute('aria-current');
}
const indexList = document.getElementById('campaign-indexes');
const indexStatus = document.getElementById('campaign-status');
const pagination = document.getElementById('campaign-pagination');
const prev = document.getElementById('campaign-prev');
const next = document.getElementById('campaign-next');
let indexPage = 1;
let request;

function indexCard(index, signal) {
  const row = document.createElement('li');
  const card = document.createElement('article');
  const frame = document.createElement('div');
  const title = document.createElement('h3');
  const summary = document.createElement('p');
  card.className = 'campaign-video-card';
  card.style.cursor = 'default';
  frame.className = 'campaign-video-frame';
  title.className = summary.className = 'campaign-video-title';
  title.textContent = index.name;
  summary.textContent = 'Loading index summary…';
  const open = document.createElement('button');
  open.className = 'text-btn campaign-video-title';
  open.textContent = `View ${index.name} videos`;
  open.addEventListener('click', () => openIndex(index));
  card.append(frame, title, summary, open);
  row.append(card);
  async function loadPreview() {
    try {
      const response = await fetch(`/api/campaign-indexes/${encodeURIComponent(index.id)}/preview`, { signal });
      if (!response.ok) throw new Error('Preview unavailable');
      const preview = await response.json();
      if (preview.thumbnail) {
        const image = document.createElement('img');
        image.alt = '';
        image.src = preview.thumbnail;
        frame.append(image);
      }
      summary.textContent = preview.description ? preview.description
        : preview.empty ? 'This index has no videos.' : 'TwelveLabs summary unavailable.';
      if (preview.description) {
        const coverage = document.createElement('small');
        const parts = [`${preview.analyzed + preview.frames} of ${preview.total} videos represented`];
        if (preview.frames) parts.push(`${preview.frames} from thumbnails`);
        coverage.textContent = parts.join(' · ');
        card.append(coverage);
      }
    } catch {
      if (!signal.aborted) summary.textContent = 'TwelveLabs summary unavailable.';
    }
  }
  return { row, loadPreview };
}

async function loadIndexes(page) {
  closeIndex();
  request?.abort();
  request = new AbortController();
  const { signal } = request;
  indexList.replaceChildren();
  pagination.classList.add('hidden');
  indexStatus.textContent = 'Loading indexes…';
  try {
    const response = await fetch(`/api/campaign-indexes?page=${page}`, { signal });
    const result = await response.json();
    if (signal.aborted) return;
    if (!response.ok) throw new Error(result.error);
    indexPage = page;
    const cards = result.indexes.map(index => indexCard(index, signal));
    indexList.append(...cards.map(card => card.row));
    indexStatus.textContent = cards.length ? `Page ${page} of ${result.totalPages}` : 'No indexes available.';
    pagination.classList.toggle('hidden', result.totalPages <= 1);
    prev.disabled = page <= 1;
    next.disabled = page >= result.totalPages;
    for (let start = 0; start < cards.length && !signal.aborted; start += 3) {
      await Promise.all(cards.slice(start, start + 3).map(card => card.loadPreview()));
    }
  } catch (error) {
    if (!signal.aborted) indexStatus.textContent = error.message;
  }
}

reviewNav.addEventListener('click', () => { request?.abort(); closeIndex(); showWorkspace(false); });
campaignNav.addEventListener('click', () => { showWorkspace(true); loadIndexes(1); });
prev.addEventListener('click', () => loadIndexes(indexPage - 1));
next.addEventListener('click', () => loadIndexes(indexPage + 1));

const indexDetail = document.getElementById('index-detail');
const indexBrief = document.getElementById('index-brief');
const indexReview = document.getElementById('index-review');
const indexProgress = document.getElementById('index-progress');
const indexEvidence = document.getElementById('index-evidence');
const indexPlayer = document.getElementById('index-player');
const indexWatch = document.getElementById('index-watch');
const playbackStatus = document.getElementById('index-playback-status');
const indexSessions = new Map();
let currentIndex;
let indexStream;

function clearIndexPlayer() {
  indexStream?.destroy();
  indexStream = null;
  indexPlayer.pause();
  indexPlayer.removeAttribute('src');
  indexPlayer.load();
  indexWatch.classList.add('hidden');
  playbackStatus.textContent = '';
}

function closeIndex() {
  currentIndex = null;
  indexDetail.classList.add('hidden');
  clearIndexPlayer();
}

function playIndexVideo(video) {
  clearIndexPlayer();
  if (!video.stream) return;
  indexWatch.classList.remove('hidden');
  if (indexPlayer.canPlayType('application/vnd.apple.mpegurl')) {
    indexPlayer.src = video.stream;
  } else if (window.Hls?.isSupported()) {
    indexStream = new window.Hls();
    indexStream.on(window.Hls.Events.ERROR, (_event, detail) => {
      if (detail.fatal) playbackStatus.textContent = 'Could not play this video stream.';
    });
    indexStream.loadSource(video.stream);
    indexStream.attachMedia(indexPlayer);
  } else {
    playbackStatus.textContent = 'Playback is unavailable in this browser.';
  }
}

function renderIndexVideos(session) {
  indexList.replaceChildren();
  for (const video of session.rows) {
    const row = document.createElement('li');
    const card = document.createElement('article');
    const title = document.createElement('h3');
    const state = document.createElement('p');
    card.className = 'campaign-video-card';
    title.className = state.className = 'campaign-video-title';
    title.textContent = video.name;
    if (video.thumbnail) {
      const frame = document.createElement('div');
      frame.className = 'campaign-video-frame';
      const image = document.createElement('img');
      image.alt = '';
      image.loading = 'lazy';
      image.src = video.thumbnail;
      frame.append(image);
      card.append(frame);
    }
    const status = {
      queued: 'Queued',
      analyzing: 'Analyzing…',
      failed: `Analysis unavailable: ${video.error}`,
      complete: `Recommendation: ${video.result?.decision || 'REVIEW'}`
    };
    state.textContent = status[video.status] || (video.stream ? 'Ready for review' : 'Playback unavailable');
    card.append(title, state);
    const action = document.createElement('button');
    action.className = 'text-btn campaign-video-title';
    action.textContent = video.result ? 'View decision and evidence' : 'Play video';
    action.disabled = !video.result && !video.stream;
    action.addEventListener('click', () => {
      playIndexVideo(video);
      indexEvidence.replaceChildren();
      if (video.result) renderResult(video.result, indexEvidence, video.stream ? indexPlayer : null);
      else indexWatch.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });
    card.append(action);
    if (video.result) {
      const label = document.createElement('label');
      label.className = 'campaign-video-title';
      label.textContent = 'Final decision ';
      const decision = document.createElement('select');
      for (const value of ['Pending', 'Approve', 'Review', 'Block']) decision.add(new Option(value));
      decision.value = session.decisions.get(video.id) || 'Pending';
      decision.addEventListener('change', () => session.decisions.set(video.id, decision.value));
      label.append(decision);
      card.append(label);
    }
    row.append(card);
    indexList.append(row);
  }
}

async function openIndex(index) {
  request?.abort();
  request = new AbortController();
  const { signal } = request;
  currentIndex = index;
  indexList.replaceChildren();
  pagination.classList.add('hidden');
  indexDetail.classList.remove('hidden');
  indexEvidence.replaceChildren();
  clearIndexPlayer();
  document.getElementById('index-name').textContent = index.name;
  const existing = indexSessions.get(index.id);
  indexBrief.value = existing?.brief ?? document.getElementById('campaign-brief').value;
  indexReview.disabled = true;
  indexProgress.textContent = '';
  indexStatus.textContent = 'Loading videos…';
  try {
    const response = await fetch(`/api/campaign-indexes/${encodeURIComponent(index.id)}/videos`, { signal });
    if (!response.ok) throw new Error('Could not load the videos in this index.');
    const { videos } = await response.json();
    if (signal.aborted) return;
    const session = existing ?? { rows: videos, decisions: new Map(), running: false };
    if (!existing) indexSessions.set(index.id, session);
    indexStatus.textContent = videos.length ? `${videos.length} videos` : 'No videos in this index.';
    indexProgress.textContent = session.message || '';
    indexReview.disabled = !videos.length || session.running;
    renderIndexVideos(session);
  } catch (error) {
    if (!signal.aborted) indexStatus.textContent = error.message;
  }
}

document.getElementById('index-back').addEventListener('click', () => loadIndexes(1));
indexReview.addEventListener('click', async () => {
  const index = currentIndex;
  if (!index) return;
  const session = indexSessions.get(index.id);
  const campaign = indexBrief.value.trim();
  if (!campaign) {
    indexProgress.textContent = 'Enter a campaign brief to start.';
    indexBrief.focus();
    return;
  }
  if (!session || session.running) return;

  session.running = true;
  session.brief = campaign;
  indexReview.disabled = true;
  function update(message) {
    session.message = message;
    if (currentIndex?.id === index.id) indexProgress.textContent = message;
  }
  update('Starting index review…');
  try {
    const response = await fetch(`/api/campaign-indexes/${encodeURIComponent(index.id)}/reviews`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ campaign })
    });
    if (!response.ok) {
      const error = await response.json().catch(() => ({}));
      throw new Error(error.error || 'Could not start the index review.');
    }
    const { reviewId } = await response.json();
    session.decisions.clear();
    for (;;) {
      const status = await fetch(`/api/index-reviews/${encodeURIComponent(reviewId)}`);
      if (!status.ok) throw new Error('Could not retrieve the index review.');
      const job = await status.json();
      session.rows = job.rows;
      const complete = job.rows.filter(row => row.status === 'complete').length;
      const failed = job.rows.filter(row => row.status === 'failed').length;
      update(`${complete} of ${job.rows.length} videos reviewed${failed ? ` · ${failed} unavailable` : ''}${job.done ? ' · Review the evidence and set final decisions.' : ' · Analysis in progress…'}`);
      if (job.done) break;
      await new Promise(resolve => setTimeout(resolve, 3000));
    }
  } catch (error) {
    update(error.message);
  } finally {
    session.running = false;
    if (currentIndex?.id === index.id) {
      indexReview.disabled = false;
      renderIndexVideos(session);
    }
  }
});
