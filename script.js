const $ = id => document.getElementById(id);
let allQuestions = [], active = [], responses = [], activeFileFilter = '', index = 0, timerId = null, secondsLeft = 0;

const unique = arr => [...new Set(arr.filter(v => v !== undefined && v !== null && String(v).trim() !== '').map(String))]
  .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
const isWrittenQuestion = q => q.type === 'written' || !Array.isArray(q.options) || q.options.length === 0;
const getScore = () => responses.filter(r => r.status === 'correct').length;

function fillSelect(id, values, first) {
  const el = $(id), old = el.value;
  el.innerHTML = '';
  const opt = document.createElement('option');
  opt.value = '';
  opt.textContent = first;
  el.append(opt);
  values.forEach(v => {
    const o = document.createElement('option');
    o.value = v;
    o.textContent = v;
    el.append(o);
  });
  if (values.includes(old)) el.value = old;
}

function refreshFilters() {
  const t = $('qType').value;
  const byType = allQuestions.filter(q => !t || (t === 'written' ? isWrittenQuestion(q) : !isWrittenQuestion(q)));
  const s = $('subject').value;
  fillSelect('subject', unique(byType.map(q => q.subject)), 'All subjects');
  const bySubject = byType.filter(q => !s || q.subject === s);
  const l = $('lesson').value;
  fillSelect('lesson', unique(bySubject.map(q => q.lesson)), 'All lessons');
  const byLesson = bySubject.filter(q => !l || q.lesson === l);
  const y = $('year').value;
  fillSelect('year', unique(byLesson.map(q => q.year)), 'All years');
  const byYear = byLesson.filter(q => !y || String(q.year) === y);
  fillSelect('subtopic', unique(byYear.map(q => q.subtopic)), 'All sub-topics');
}

['qType', 'subject', 'lesson', 'year'].forEach(id => $(id).addEventListener('change', refreshFilters));

function toImageSrc(path) {
  if (!path) return '';
  const clean = String(path).trim().replace(/^\/+/, '');
  if (/^(https?:\/\/|data:|blob:)/i.test(clean)) return clean;
  const rel = clean.startsWith('images/') ? clean : `images/${clean}`;
  return './' + rel.split('/').map(encodeURIComponent).join('/');
}

function normalizeQuestions(list, file = '') {
  return (Array.isArray(list) ? list : []).map(q => ({
    ...q,
    _file: file || q._file || '',
    image: toImageSrc(q.image),
    answerImage: toImageSrc(q.answerImage),
    options: Array.isArray(q.options)
      ? q.options.map(o => (o && typeof o === 'object' && o.image ? { ...o, image: toImageSrc(o.image) } : o))
      : []
  }));
}

function applyUrlPresets() {
  const params = new URLSearchParams(window.location.search);
  const type = params.get('type') || params.get('qType');
  const subject = params.get('subject');
  const lesson = params.get('lesson');
  const year = params.get('year');
  const subtopic = params.get('subtopic');
  const mode = params.get('mode');
  const mins = params.get('mins');
  const autostart = params.get('autostart') === '1';

  activeFileFilter = params.get('file') || '';

  if (type && $('qType')) $('qType').value = type;
  if (mode && $('mode')) $('mode').value = mode;
  if (mins && $('minsPerQuestion')) {
    $('minsPerQuestion').value = mins;
    localStorage.setItem('mins_per_question', mins);
  }

  refreshFilters();

  const pick = (id, val) => {
    const el = $(id);
    if (val && el && [...el.options].some(o => o.value === val)) {
      el.value = val;
      refreshFilters();
    }
  };

  pick('subject', subject);
  pick('lesson', lesson);
  pick('year', year);
  pick('subtopic', subtopic);

  if (autostart && allQuestions.length) {
    startQuiz();
  }
}

async function loadQuestions() {
  try {
    const manifest = await fetch('./questions/manifest.json').then(r => {
      if (!r.ok) throw Error('Could not read questions/manifest.json');
      return r.json();
    });
    const files = Array.isArray(manifest) ? manifest : (manifest.files || []);
    const loaded = await Promise.all(files.map(async file => {
      const data = await fetch('./questions/' + encodeURIComponent(file)).then(r => {
        if (!r.ok) throw Error('Could not load ' + file);
        return r.json();
      });
      const list = Array.isArray(data) ? data : (data.questions || []);
      return normalizeQuestions(list, file);
    }));
    allQuestions = loaded.flat();
    refreshFilters();
    $('available').textContent = `${allQuestions.length} question(s) loaded from ${files.length} file(s).`;
    applyUrlPresets();
  } catch (e) {
    $('available').textContent = e.message + '. Use "Load JSON files (no server)" if opening locally.';
    $('quizContent').innerHTML = '<div class="empty"><h2>No questions loaded yet</h2><p class="muted">Publish <code>questions/manifest.json</code> or pick local JSON files in the sidebar.</p></div>';
  }
}

$('localFiles').addEventListener('change', async e => {
  const files = [...e.target.files];
  if (!files.length) return;
  try {
    const loaded = await Promise.all(files.map(async f => {
      const data = JSON.parse(await f.text());
      const list = Array.isArray(data) ? data : (data.questions || []);
      return normalizeQuestions(list, f.name);
    }));
    allQuestions = loaded.flat();
    refreshFilters();
    $('available').textContent = `${allQuestions.length} question(s) loaded from ${files.length} local file(s).`;
    $('quizContent').innerHTML = '<div class="empty"><h2>Questions loaded</h2><p class="muted">Choose filters and select <b>Start quiz</b> to begin.</p></div>';
    applyUrlPresets();
  } catch (err) {
    $('available').textContent = 'Error reading JSON file(s): ' + err.message;
  }
});

function shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function formatTime(sec) {
  const safe = Math.max(0, Math.floor(Number(sec) || 0));
  return `${Math.floor(safe / 60)}:${String(safe % 60).padStart(2, '0')}`;
}

function paintTimer() {
  const el = $('timer');
  if (!el) return;
  el.textContent = formatTime(secondsLeft);
  el.classList.toggle('low', secondsLeft <= 60);
}

function stopTimer() {
  if (timerId !== null) {
    clearInterval(timerId);
    timerId = null;
  }
}

function startTimer(totalSeconds) {
  stopTimer();
  secondsLeft = Math.max(1, Math.round(Number(totalSeconds) || 0));
  paintTimer();
  timerId = setInterval(() => {
    secondsLeft -= 1;
    if (secondsLeft <= 0) {
      secondsLeft = 0;
      stopTimer();
      index = active.length;
      render(true);
      return;
    }
    paintTimer();
  }, 1000);
}

function startQuiz() {
  const t = $('qType').value;
  active = allQuestions.filter(q =>
    (!activeFileFilter || q._file === activeFileFilter) &&
    (!t || (t === 'written' ? isWrittenQuestion(q) : !isWrittenQuestion(q))) &&
    (!$('subject').value || q.subject === $('subject').value) &&
    (!$('lesson').value || q.lesson === $('lesson').value) &&
    (!$('year').value || String(q.year) === $('year').value) &&
    (!$('subtopic').value || q.subtopic === $('subtopic').value)
  );
  if ($('mode').value === 'random') shuffle(active);
  responses = active.map(() => ({
    status: 'unanswered',
    picked: null,
    text: '',
    marks: null,
    maxMarks: null,
    feedback: ''
  }));
  index = 0;
  if (active.length) {
    const raw = parseFloat($('minsPerQuestion').value);
    const mins = Number.isFinite(raw) && raw > 0 ? raw : 2.4;
    startTimer(active.length * mins * 60);
  } else {
    stopTimer();
  }
  render();
}

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
}

function media(path, cls) {
  return path ? `<img class="${cls}" src="${esc(path)}" alt="Question illustration" onerror="this.style.display='none'">` : '';
}

function saveDraft() {
  const q = active[index], r = responses[index];
  if (!q || !r || r.status === 'correct' || r.status === 'wrong') return;
  if (isWrittenQuestion(q)) {
    const ta = $('writtenInput');
    if (ta) r.text = ta.value;
  } else {
    const chosen = document.querySelector('input[name="answer"]:checked');
    if (chosen) r.picked = Number(chosen.value);
  }
}

function renderMcqFeedback(q, r) {
  const correct = Number(q.correctAnswer), picked = Number(r.picked);
  const ans = q.options?.[correct];
  const fb = $('feedback');
  fb.className = 'feedback ' + (r.status === 'correct' ? 'good' : 'bad');
  fb.innerHTML = `<b>${r.status === 'correct' ? 'Correct!' : 'Not quite.'}</b> Correct answer: ${ans?.text ?? ans ?? 'See explanation'}${ans?.image ? media(ans.image, 'answer-image') : ''}${q.answerImage ? media(q.answerImage, 'answer-image') : ''}<div style="margin-top:9px"><b>Explanation:</b> ${q.explanation || 'No explanation supplied.'}</div>`;
  if (window.MathJax?.typesetPromise) MathJax.typesetPromise([fb]);
}

function renderWrittenFeedback(q, r) {
  const fb = $('feedback'), maxMarks = r.maxMarks ?? (Number(q.maxMarks) || 10);
  fb.className = 'feedback ' + (r.status === 'correct' ? 'good' : 'bad');
  fb.innerHTML = `<b>${r.status === 'correct' ? 'Pass' : 'Needs work'}</b> (${esc(r.marks ?? 0)}/${esc(maxMarks)})<div style="margin-top:8px">${esc(r.feedback || '')}</div>${media(q.answerImage, 'answer-image')}<div style="margin-top:8px"><b>Explanation:</b> ${q.explanation || 'No explanation supplied.'}</div>`;
  if (window.MathJax?.typesetPromise) MathJax.typesetPromise([fb]);
}

function render(timedOut = false) {
  const root = $('quizContent');
  if (!active.length) {
    root.innerHTML = '<div class="empty"><h2>No matching questions</h2><p class="muted">Try clearing or changing the filters.</p></div>';
    return;
  }
  if (index >= active.length) {
    stopTimer();
    const totalScore = getScore();
    const pendingCount = responses.filter(r => r.status === 'skipped' || r.status === 'unanswered').length;
    const reviewItems = active.map((q, i) => {
      const r = responses[i] || { status: 'unanswered' };
      const isWritten = isWrittenQuestion(q);
      const badge = r.status === 'correct' ? 'Correct' : r.status === 'wrong' ? 'Wrong' : 'Skipped';
      let body = '';
      if (isWritten) {
        body = `<p><b>Your answer:</b> ${esc(r.text || '—')}</p>${r.marks !== null ? `<p><b>Marks:</b> ${esc(r.marks)}/${esc(r.maxMarks ?? (Number(q.maxMarks) || 10))}</p>` : ''}${r.feedback ? `<p><b>Feedback:</b> ${esc(r.feedback)}</p>` : ''}`;
      } else {
        const pickedOpt = r.picked !== null && r.picked !== undefined ? q.options?.[r.picked] : null;
        const correctOpt = q.options?.[Number(q.correctAnswer)];
        body = `<p><b>Your answer:</b> ${pickedOpt ? (pickedOpt.text ?? pickedOpt) : '—'}${pickedOpt?.image ? media(pickedOpt.image, 'opt-image') : ''}</p><p><b>Correct answer:</b> ${correctOpt ? (correctOpt.text ?? correctOpt) : '—'}${correctOpt?.image ? media(correctOpt.image, 'opt-image') : ''}</p>`;
      }
      return `<details class="review-item ${esc(r.status)}"><summary><span><b>Q${i + 1}</b> · ${esc(badge)}</span><span class="muted">${esc(q.year || '')} ${esc(q.subject || '')}</span></summary><div class="review-body"><div class="question">${q.question || ''}</div>${body}<div class="explanation" style="margin-top:8px"><b>Explanation:</b> ${q.explanation || 'No explanation supplied.'}</div></div></details>`;
    }).join('');

    root.innerHTML = `
      <div class="empty">
        <h2>${timedOut ? 'Time is up!' : 'Quiz complete'}</h2>
        <p>You scored <b>${totalScore} / ${active.length}</b> (${Math.round(totalScore / active.length * 100)}%)</p>
        ${pendingCount ? `<p class="muted">${pendingCount} unanswered / skipped</p>` : ''}
        <div class="actions" style="justify-content:center">
          <button id="again">Try again</button>
          ${pendingCount ? '<button id="retryMissed" class="secondary">Jump to first skipped</button>' : ''}
        </div>
      </div>
      <div class="review-list">${reviewItems}</div>
    `;
    $('again').onclick = startQuiz;
    if ($('retryMissed')) {
      $('retryMissed').onclick = () => {
        index = Math.max(0, responses.findIndex(r => r.status === 'skipped' || r.status === 'unanswered'));
        render();
      };
    }
    if (window.MathJax?.typesetPromise) MathJax.typesetPromise([root]);
    return;
  }

  const q = active[index], r = responses[index], options = q.options || [], isWritten = isWrittenQuestion(q);
  const locked = r.status === 'correct' || r.status === 'wrong';
  const navHtml = `<div class="q-nav">${active.map((_, i) => `<button type="button" class="q-pill ${esc(responses[i]?.status || 'unanswered')} ${i === index ? 'current' : ''}" data-jump="${i}">${i + 1}</button>`).join('')}</div>`;

  root.innerHTML = `
    <div class="topline">
      <span class="status">Question ${index + 1} of ${active.length}</span>
      <span id="timer" class="timer-badge ${secondsLeft <= 60 ? 'low' : ''}">${formatTime(secondsLeft)}</span>
      <span class="status">Score: ${getScore()}</span>
    </div>
    <div class="progress"><span style="width:${index / active.length * 100}%"></span></div>
    <div class="meta">${[q.subject, q.lesson, q.year, q.subtopic].filter(Boolean).map(v => `<span class="chip">${esc(v)}</span>`).join('')}</div>
    <div class="question">${q.question || ''}</div>${media(q.image, 'qimage')}
    ${isWritten
      ? `<div class="written-wrap"><div class="written-bar"><div class="written-tools"><button type="button" data-ins="$...$">Inline $</button><button type="button" data-ins="$$...$$">Block $$</button><button type="button" data-ins="\\frac{}{}">Fraction</button></div><span id="writtenCount" class="status">0 words</span></div><textarea id="writtenInput" class="written-box" placeholder="Write your derivation, steps, or explanation here...">${esc(r.text || '')}</textarea></div>`
      : `<div id="options">${options.map((o, i) => `<label class="option ${locked && i === Number(q.correctAnswer) ? 'correct' : locked && i === Number(r.picked) ? 'wrong' : ''}"><input type="radio" name="answer" value="${i}" ${Number(r.picked) === i ? 'checked' : ''} ${locked ? 'disabled' : ''}><span>${o?.text ?? o}</span>${o?.image ? media(o.image, 'opt-image') : ''}</label>`).join('')}</div>`
    }
    <div class="actions">
      <button id="check" ${locked ? 'disabled' : ''}>${isWritten ? 'Mark with Gemini' : 'Check answer'}</button>
      <button id="skip" class="secondary">Skip</button>
      <button id="next" class="secondary">${index === active.length - 1 ? 'Finish & review' : 'Next question'}</button>
    </div>
    ${navHtml}
    <div id="feedback"></div>
  `;

  paintTimer();
  if (isWritten) {
    const ta = $('writtenInput'), cnt = $('writtenCount');
    ta.disabled = locked;
    const sync = () => {
      const w = ta.value.trim() ? ta.value.trim().split(/\s+/).length : 0;
      cnt.textContent = `${w} ${w === 1 ? 'word' : 'words'}`;
      if (!locked) r.text = ta.value;
    };
    sync();
    ta.addEventListener('input', sync);
    root.querySelectorAll('[data-ins]').forEach(btn => btn.addEventListener('click', () => {
      if (locked) return;
      const tpl = btn.dataset.ins, s = ta.selectionStart, e = ta.selectionEnd;
      const val = tpl.includes('...') ? tpl.replace('...', ta.value.slice(s, e)) : tpl;
      ta.setRangeText(val, s, e, 'end');
      ta.focus();
      sync();
    }));
  } else {
    root.querySelectorAll('input[name="answer"]').forEach(inp => inp.addEventListener('change', () => {
      if (!locked) r.picked = Number(inp.value);
    }));
  }

  if (locked) {
    if (isWritten) renderWrittenFeedback(q, r);
    else renderMcqFeedback(q, r);
  }

  root.querySelectorAll('[data-jump]').forEach(btn => {
    btn.onclick = () => { saveDraft(); index = Number(btn.dataset.jump); render(); };
  });

  if (window.MathJax?.typesetPromise) MathJax.typesetPromise([root]);
  $('check').onclick = isWritten ? checkWrittenAnswer : checkAnswer;
  $('skip').onclick = () => {
    saveDraft();
    if (r.status === 'unanswered') r.status = 'skipped';
    const nextPending = responses.findIndex((item, i) => i > index && (item.status === 'unanswered' || item.status === 'skipped'));
    const firstPending = responses.findIndex(item => item.status === 'unanswered' || item.status === 'skipped');
    if (nextPending !== -1) index = nextPending;
    else if (firstPending !== -1) index = firstPending;
    else index = active.length;
    render();
  };
  $('next').onclick = () => { saveDraft(); index++; render(); };
}

function checkAnswer() {
  const r = responses[index];
  if (!r || r.status === 'correct' || r.status === 'wrong') return;
  const chosen = document.querySelector('input[name="answer"]:checked');
  if (!chosen) { $('feedback').textContent = 'Please select an answer first.'; return; }
  const q = active[index], picked = Number(chosen.value), correct = Number(q.correctAnswer);
  r.picked = picked;
  r.status = picked === correct ? 'correct' : 'wrong';
  document.querySelectorAll('.option').forEach((el, i) => {
    if (i === correct) el.classList.add('correct');
    else if (i === picked) el.classList.add('wrong');
    el.querySelector('input').disabled = true;
  });
  renderMcqFeedback(q, r);
  $('check').disabled = true;
}

async function checkWrittenAnswer() {
  const r = responses[index];
  if (!r || r.status === 'correct' || r.status === 'wrong') return;
  const ta = $('writtenInput'), fb = $('feedback'), studentAnswer = ta?.value.trim() || '';
  if (!studentAnswer) { fb.className = 'feedback bad'; fb.textContent = 'Write an answer first.'; return; }
  const apiKey = $('geminiKey')?.value.trim() || '';
  if (!apiKey) { fb.className = 'feedback bad'; fb.textContent = 'Open "Timer, API & files" and paste your Gemini API key.'; return; }
  const q = active[index], maxMarks = Number(q.maxMarks) || 10;
  $('check').disabled = true;
  fb.className = 'feedback';
  fb.textContent = 'Marking with Gemini...';
  const prompt = [
    `Grade this answer out of ${maxMarks}. Reply ONLY with JSON: {"marks":number,"pass":boolean,"feedback":string}`,
    `Question: ${q.question || ''}`,
    `Rubric/Explanation: ${q.rubric || q.explanation || 'Standard marking'}`,
    `Student answer: ${studentAnswer}`
  ].join('\n');
  try {
    const model = 'gemini-2.5-flash';
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { responseMimeType: 'application/json' }
      })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error?.message || `HTTP ${res.status}`);
    const raw = (data.candidates?.[0]?.content?.parts || []).map(p => p.text || '').join('').trim();
    const parsed = JSON.parse(raw.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '') || '{}');
    const marks = Number(parsed.marks ?? 0), passed = Boolean(parsed.pass ?? marks >= maxMarks * 0.5);
    r.text = studentAnswer;
    r.marks = marks;
    r.maxMarks = maxMarks;
    r.feedback = parsed.feedback || '';
    r.status = passed ? 'correct' : 'wrong';
    ta.disabled = true;
    renderWrittenFeedback(q, r);
  } catch (err) {
    $('check').disabled = false;
    fb.className = 'feedback bad';
    fb.textContent = `Marking failed: ${err.message}`;
  }
}

$('geminiKey').value = localStorage.getItem('gemini_api_key') || '';
$('geminiKey').addEventListener('input', e => localStorage.setItem('gemini_api_key', e.target.value.trim()));
const savedMins = localStorage.getItem('mins_per_question');
if (savedMins !== null) $('minsPerQuestion').value = savedMins;
$('minsPerQuestion').addEventListener('input', e => localStorage.setItem('mins_per_question', e.target.value));
const adv = document.querySelector('details.advanced');
if (adv) {
  adv.open = localStorage.getItem('advanced_open') === '1';
  adv.addEventListener('toggle', () => localStorage.setItem('advanced_open', adv.open ? '1' : '0'));
}

$('start').onclick = startQuiz;
$('resetFilters').onclick = () => {
  activeFileFilter = '';
  ['qType', 'subject', 'lesson', 'year', 'subtopic'].forEach(id => { $(id).value = ''; });
  refreshFilters();
};
loadQuestions();
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}
