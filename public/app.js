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

function renderResult(data) {
  latestResult = data;
  const decision = ['APPROVE','REVIEW','BLOCK'].includes(String(data.decision).toUpperCase()) ? String(data.decision).toUpperCase() : 'REVIEW';
  const rel = data.campaign_relevance || {};
  const findings = Array.isArray(data.policy_findings) ? data.policy_findings : [];
  const evidenceCount = findings.reduce((sum, item) => sum + (item.evidence || []).length, 0);
  const rows = findings.map(item => {
    const status = String(item.status || 'review').toLowerCase();
    const evidence = (item.evidence || []).map(ev => `<div class="finding"><div class="finding-top"><span class="finding-tag ${escapeHtml(status)}">${escapeHtml(String(item.severity || status).toUpperCase())}</span><span class="finding-title">${escapeHtml(item.category)}</span><button class="finding-time" data-seek="${Number(ev.start) || 0}">${formatTime(ev.start)}${ev.end != null ? `–${formatTime(ev.end)}` : ''} ↗</button></div><p>${escapeHtml(ev.observation)}</p><span class="finding-modality">${escapeHtml(ev.modality || 'video')}</span></div>`).join('');
    return `<div class="finding"><div class="finding-top"><span class="finding-tag ${escapeHtml(status)}">${escapeHtml(status === 'clear' ? 'CLEAR' : status.toUpperCase())}</span><span class="finding-title">${escapeHtml(item.category)}</span></div><p>${escapeHtml(item.rationale || '')}</p></div>${evidence}`;
  }).join('');
  resultContent.innerHTML = `<div class="decision-row"><span class="decision-badge ${decision}">${decision}</span><div class="decision-copy"><strong>Automated recommendation</strong>${escapeHtml(data.decision_rationale || 'Review the evidence before final enforcement.')}</div><div class="relevance"><b>${escapeHtml(rel.score ?? '—')}<small style="display:inline;font-size:11px">${rel.score == null ? '' : '%'}</small></b><small>campaign match</small></div></div><div class="result-description"><div class="result-label">VIDEO DESCRIPTION</div>${escapeHtml(data.description || 'No description returned.')}</div><div class="result-label" style="margin-bottom:9px">POLICY CHECKS · ${findings.length} CATEGORIES · ${evidenceCount} EVIDENCE MOMENTS</div><div class="finding-list">${rows || '<div class="empty-evidence">No policy findings were returned.</div>'}</div><div class="loading-status">${data.sample ? 'Illustrative sample result · not generated from an uploaded video' : `Analyzed with TwelveLabs ${escapeHtml(data.model || 'Pegasus')} · confirm flagged moments before enforcement`}</div>`;
  analysisPanel.classList.remove('hidden');
  analysisPanel.scrollIntoView({ behavior: 'smooth', block: 'start' });
  document.querySelectorAll('[data-seek]').forEach(button => button.addEventListener('click', () => {
    const video = document.getElementById('video-preview');
    if (selectedFile) { video.currentTime = Number(button.dataset.seek) || 0; video.play().catch(() => {}); video.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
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
const campaignBack = document.getElementById('campaign-back');
const preview = document.getElementById('campaign-preview');
const player = document.getElementById('campaign-player');
const playbackStatus = document.getElementById('campaign-playback-status');
let activeIndex = null;
let listRequest;
let hls;

function stopCampaignPlayer() {
  hls?.destroy();
  hls = null;
  player.pause();
  player.removeAttribute('src');
  player.load();
  preview.classList.add('hidden');
  playbackStatus.textContent = '';
}

function previewCampaignVideo(video) {
  stopCampaignPlayer();
  document.getElementById('campaign-video-name').textContent = video.name;
  preview.classList.remove('hidden');
  if (player.canPlayType('application/vnd.apple.mpegurl')) {
    player.src = video.stream;
  } else if (window.Hls?.isSupported()) {
    hls = new window.Hls();
    hls.on(window.Hls.Events.ERROR, (_event, detail) => {
      if (detail.fatal) playbackStatus.textContent = 'This stream could not be played.';
    });
    hls.loadSource(video.stream);
    hls.attachMedia(player);
  } else {
    playbackStatus.textContent = 'HLS playback is unavailable in this browser.';
  }
}
const campaignStatus = document.getElementById('campaign-status');
const campaignIndexes = document.getElementById('campaign-indexes');
const campaignPagination = document.getElementById('campaign-pagination');
const campaignPrev = document.getElementById('campaign-prev');
const campaignNext = document.getElementById('campaign-next');
let indexPage = 1;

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

async function loadCampaignIndexes(page) {
  listRequest?.abort();
  listRequest = new AbortController();
  const { signal } = listRequest;
  const index = activeIndex;
  const path = index ? `/api/campaign-indexes/${encodeURIComponent(index.id)}/videos` : '/api/campaign-indexes';
  campaignBack.classList.toggle('hidden', !index);
  document.getElementById('campaign-index-name').textContent = index?.name ?? '';
  campaignPagination.classList.add('hidden');
  campaignIndexes.replaceChildren();
  campaignStatus.textContent = index ? 'Loading videos…' : 'Loading indexes…';

  try {
    const response = await fetch(`${path}?page=${page}`, { signal });
    const result = await response.json();
    if (signal.aborted) return;
    if (!response.ok) throw new Error(result.error);
    indexPage = page;

    for (const index of result.indexes) {
      const row = document.createElement('li');
      const name = document.createElement('button');
      const details = document.createElement('p');
      name.className = 'text-btn';
      name.textContent = index.name;
      if (activeIndex) {
        name.disabled = !index.stream;
        name.addEventListener('click', () => previewCampaignVideo(index));
        details.textContent = index.stream ? '' : 'Playback unavailable.';
      } else {
        name.addEventListener('click', () => {
          activeIndex = index;
          loadCampaignIndexes(1);
        });
        details.textContent = [Number.isInteger(index.videoCount) ? `${index.videoCount} videos` : '', ...index.models]
          .filter(Boolean).join(' · ');
      }
      row.append(name, details);
      campaignIndexes.append(row);
    }
    campaignStatus.textContent = result.indexes.length
      ? `Page ${page} of ${result.totalPages || 1}`
      : index ? 'No videos in this index.' : 'No indexes available.';
    campaignPagination.classList.toggle('hidden', result.totalPages <= 1);
    campaignPrev.disabled = page <= 1;
    campaignNext.disabled = page >= result.totalPages;
  } catch (error) {
    if (signal.aborted) return;
    campaignStatus.textContent = error.message || 'Could not load indexes. Try again.';
  }
}

reviewNav.addEventListener('click', () => {
  listRequest?.abort();
  stopCampaignPlayer();
  showWorkspace(false);
});
function openIndexes() {
  stopCampaignPlayer();
  activeIndex = null;
  loadCampaignIndexes(1);
}
campaignNav.addEventListener('click', () => {
  showWorkspace(true);
  openIndexes();
});
campaignBack.addEventListener('click', openIndexes);
campaignPrev.addEventListener('click', () => loadCampaignIndexes(indexPage - 1));
campaignNext.addEventListener('click', () => loadCampaignIndexes(indexPage + 1));
