import { renderAdminTools } from './admin.js';
import { api } from './api.js';

const pct = value => value == null || !Number.isFinite(Number(value)) ? '—' : `${Number(value).toFixed(1)}%`;
const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[ch]));

export async function renderDashboard(root, user, onLogout) {
  const studentMode = user.role === 'STUDENT';
  const facultyMode = user.role === 'FACULTY';
  let profile = null;
  let facultyWorkspace = null;
  let overview = null;
  let recommendations = [];
  let loadError = '';
  try {
    if (studentMode) {
      const result = await api('/academic/me');
      profile = result.student;
      try { recommendations = (await api('/assistant/recommendations')).recommendations || []; } catch { /* recommendations are optional */ }
    } else if (user.role === 'FACULTY') {
      facultyWorkspace = await api('/faculty/me');
    } else {
      overview = await api('/academic/overview');
    }
  } catch (error) { loadError = error.message; }

  const results = profile?.results || [];
  const attendance = profile?.attendance || [];
  const resultAvg = results.length ? results.reduce((sum, r) => sum + (r.score / r.maxScore * 100), 0) / results.length : null;
  const attendanceAvg = attendance.length ? attendance.reduce((sum, a) => sum + (a.classesAttended / a.classesHeld * 100), 0) / attendance.length : null;
  const cards = studentMode ? [
    ['Recorded results', results.length, 'Subject-semester records', '▤'],
    ['Average result', pct(resultAvg), 'Calculated from recorded marks', '◷'],
    ['Average attendance', pct(attendanceAvg), 'Across recorded subjects', '◉'],
    ['Recommendations', recommendations.length, 'Computed from available records', '✧'],
  ] : facultyMode ? [
    ['Assigned subjects', facultyWorkspace?.subjects?.length ?? 0, 'Subjects assigned to you', '▤'],
    ['Enrolled students', facultyWorkspace?.studentCount ?? 0, 'Across your assigned subjects', '◉'],
    ['Faculty member', facultyWorkspace?.faculty?.fullName ?? '—', 'Authenticated profile', '♙'],
    ['Department', facultyWorkspace?.faculty?.department?.code ?? '—', 'Your department', '⌂'],
  ] : [
    ['Students', overview?.students ?? '—', 'Registered student profiles', '◉'],
    ['Faculty', overview?.faculty ?? '—', 'Registered faculty profiles', '♙'],
    ['Subjects', overview?.subjects ?? '—', 'Configured subjects', '▤'],
    ['Average performance', pct(overview?.averageScorePercent), 'From stored academic results', '◷'],
  ];

  root.innerHTML = `
    <main class="app-shell">
      <aside class="sidebar">
        <div class="brand-mark"><span class="brand-symbol">✦</span><span>ScholarSense<span class="brand-ai"> AI</span></span></div>
        <div class="nav-caption">WORKSPACE</div>
        <a class="side-link active" href="#overview">Overview</a>
        <a class="side-link" href="#records">Academic records</a>
        ${studentMode ? '<a class="side-link" href="#assistant">AI assistant</a>' : user.role === 'ADMIN' ? '<a class="side-link" href="#admin-tools">Data management</a>' : ''}
        <div class="sidebar-bottom"><div class="avatar">${esc(user.role.slice(0,2))}</div><div><strong>${esc(user.email)}</strong><small>${esc(user.role)}</small></div></div>
      </aside>
      <section class="main-panel" id="overview">
        <header class="topbar"><div><span class="eyebrow">ACADEMIC INTELLIGENCE</span><h1>${studentMode ? 'My academic overview' : facultyMode ? 'Faculty workspace' : 'Institution overview'}</h1></div>
          <div class="top-actions"><span class="environment-pill">${esc(user.role)} workspace</span><button class="icon-button" id="theme-toggle" title="Toggle theme" aria-label="Toggle theme">◐</button><button class="icon-button" id="refresh-btn" title="Refresh data" aria-label="Refresh data">↻</button><button class="icon-button" id="logout-btn" title="Sign out" aria-label="Sign out">⇥</button></div>
        </header>
        <section class="welcome-card"><div><span class="welcome-kicker">WELCOME TO SCHOLARSENSE AI</span><h2>${studentMode ? `Hello, ${esc(profile?.fullName || 'Student')}.` : facultyMode ? `Welcome, ${esc(facultyWorkspace?.faculty?.fullName || 'Faculty')}.` : 'Turn academic data into meaningful progress.'}</h2><p>${studentMode ? 'Understand your recorded progress and find practical next steps.' : facultyMode ? 'Manage only the students enrolled in your assigned subjects.' : 'Monitor institutional performance using authorized academic records.'}</p></div><div class="welcome-icon">✦</div></section>
        ${loadError ? `<div class="error-banner dashboard-error" role="alert">${esc(loadError)}</div>` : ''}
        <div class="section-heading"><div><h3>${studentMode ? 'Your academic snapshot' : facultyMode ? 'Your teaching snapshot' : 'Institution snapshot'}</h3><p>Metrics are calculated from records stored in the database.</p></div><span class="live-label">LIVE DATABASE DATA</span></div>
        <div class="metric-grid">${cards.map(([label,value,note,icon]) => `<article class="metric-card"><div class="metric-top"><span>${label}</span><span>${icon}</span></div><strong>${value}</strong><small>${note}</small></article>`).join('')}</div>
        <div class="content-grid" id="records">
          <article class="panel-card"><div class="panel-title"><div><h3>${studentMode ? 'Recent subject results' : facultyMode ? 'Your assigned subjects' : 'Academic data status'}</h3><p>${studentMode ? 'Your recorded semester results' : facultyMode ? 'Assigned classes and enrolled students' : 'Institution-wide data summary'}</p></div><span>▤</span></div>
            ${facultyMode ? (facultyWorkspace?.subjects?.length ? `<div class="record-list">${facultyWorkspace.subjects.map(subject=>`<div class="record-row"><div><strong>${esc(subject.code)} · ${esc(subject.name)}</strong><small>Semester ${esc(subject.semester.number)} · ${subject.students.length} students</small></div><span>${esc(subject.credits)} credits</span></div>`).join('')}</div>` : '<div class="empty-state">No subjects assigned yet. Ask your administrator to assign subjects to your faculty account.</div>') : studentMode ? (results.length ? `<div class="record-list">${results.slice(-8).map(r => `<div class="record-row"><div><strong>${esc(r.subject?.name || 'Subject')}</strong><small>Semester ${esc(r.semesterNo)}</small></div><b>${esc(r.score)}/${esc(r.maxScore)}</b><span>${pct(r.score / r.maxScore * 100)}</span></div>`).join('')}</div>` : '<div class="empty-state">No academic results have been recorded yet.</div>') : `<div class="empty-state">${overview ? `${overview.recordCount} academic result records are available. Average attendance: ${pct(overview.averageAttendancePercent)}.` : 'Institution records could not be loaded.'}</div>`}
          </article>
          <article class="panel-card"><div class="panel-title"><div><h3>${studentMode ? 'Academic support insights' : facultyMode ? 'Teaching roster' : 'Data & model guidance'}</h3><p>Based on recorded data, not assumptions</p></div><span>✧</span></div>
            <div class="insight-empty"><div class="insight-icon">◈</div><strong>${studentMode ? 'Your next steps' : facultyMode ? 'Students in your assigned subjects' : 'Institution overview'}</strong>
              ${facultyMode ? (facultyWorkspace?.subjects?.length ? facultyWorkspace.subjects.map(subject=>`<h4>${esc(subject.code)} · ${esc(subject.name)}</h4>${subject.students.length ? subject.students.map(st=>`<div class="record-row"><div><strong>${esc(st.fullName)}</strong><small>${esc(st.usn)} · ${st.attendance.length} attendance records · ${st.assessments.length} assessments</small></div><span>Sem ${esc(st.semester)}</span></div>`).join('') : '<p>No students enrolled in this subject.</p>'}`).join('') : '<p>No assigned students are available.</p>') : studentMode ? (recommendations.length ? `<ul class="recommendation-list">${recommendations.map(item => `<li>${esc(item.message)}</li>`).join('')}</ul>` : '<p>No recommendations are available yet. Add attendance, assessments or results to generate record-based insights.</p>') : `<p>Individual student risk analysis should only be enabled after validating the ML model on representative, authorized data.</p>`}
              ${studentMode ? '<button class="primary-button prediction-button" id="predict-btn">Generate ML estimate</button><div id="prediction-output"></div>' : ''}
            </div>
          </article>
        </div>
        ${facultyMode ? `<section class="panel-card" id="faculty-record-entry"><div class="panel-title"><div><h3>Record academic data</h3><p>Only students enrolled in your assigned subjects are accepted.</p></div></div><form id="faculty-record-form" class="admin-form"><div class="admin-form-grid"><label class="admin-field">Subject<select name="subjectId" required><option value="">Select subject</option>${(facultyWorkspace?.subjects||[]).map(s=>`<option value="${esc(s.id)}">${esc(s.code)} — ${esc(s.name)}</option>`).join('')}</select></label><label class="admin-field">Student<select name="studentId" required><option value="">Select student</option>${(facultyWorkspace?.subjects||[]).flatMap(s=>s.students.map(st=>`<option value="${esc(st.id)}" data-subject="${esc(s.id)}">${esc(st.fullName)} (${esc(st.usn)}) · ${esc(s.code)}</option>`)).join('')}</select></label><label class="admin-field">Record type<select name="type" id="faculty-record-type"><option value="attendance">Attendance</option><option value="assessment">Assessment</option><option value="result">Semester result</option></select></label><label class="admin-field">Classes held<input name="classesHeld" type="number" min="1"></label><label class="admin-field">Classes attended<input name="classesAttended" type="number" min="0"></label><label class="admin-field">Title (assessment)<input name="title"></label><label class="admin-field">Semester number<input name="semesterNo" type="number" min="1" max="12"></label><label class="admin-field">Score<input name="score" type="number" min="0" step="0.01"></label><label class="admin-field">Maximum score<input name="maxScore" type="number" min="0.01" step="0.01"></label></div><button class="primary-button" type="submit">Save academic record</button><p class="form-feedback" aria-live="polite"></p></form></section>` : ''}
        ${user.role === 'ADMIN' ? '<section id="admin-tools" class="admin-tools"></section>' : ''}
        ${studentMode ? `<article class="panel-card assistant-card" id="assistant"><div class="panel-title"><div><h3>✧ ScholarSense Academic Assistant</h3><p>Grounded summaries of the academic records your account can access.</p></div><span class="assistant-status">RECORD-BASED</span></div><div class="chat-window" id="chat-window" aria-live="polite"><div class="chat-message assistant"><span>AI</span><p>Hi! I can summarize the academic records available to your account. Ask about attendance, marks, performance or improvement suggestions.</p></div></div><form class="chat-form" id="chat-form"><input id="chat-question" maxlength="1000" placeholder="Ask about attendance, marks or improvement…" required /><button class="primary-button" id="chat-send">Send</button></form><small class="privacy-note">Assistant responses are informational support, not official academic decisions or guaranteed predictions.</small></article>` : ''}
        <footer>ScholarSense AI <span>•</span> Academic intelligence platform</footer>
      </section>
    </main>`;

  root.querySelector('#logout-btn').addEventListener('click', onLogout);
  root.querySelector('#refresh-btn').addEventListener('click', () => renderDashboard(root, user, onLogout));
  root.querySelector('#theme-toggle').addEventListener('click', () => document.body.classList.toggle('dark-theme'));

  if (user.role === 'ADMIN') await renderAdminTools(root);
  if (facultyMode) {
    const form=root.querySelector('#faculty-record-form');
    form?.querySelector('[name="subjectId"]')?.addEventListener('change',e=>{const sid=e.target.value;form.querySelectorAll('[name="studentId"] option').forEach(o=>{if(o.value)o.hidden=o.dataset.subject!==sid;});form.querySelector('[name="studentId"]').value='';});
    form?.addEventListener('submit',async e=>{e.preventDefault();const feedback=form.querySelector('.form-feedback'),button=form.querySelector('button');const body=Object.fromEntries(new FormData(form).entries());for(const k of ['classesHeld','classesAttended','score','maxScore','semesterNo'])if(body[k])body[k]=Number(body[k]);button.disabled=true;try{await api('/faculty/records',{method:'POST',body});feedback.textContent='Academic record saved.';feedback.className='form-feedback success';form.reset();}catch(err){feedback.textContent=err.message;feedback.className='form-feedback failure';}finally{button.disabled=false;}});
  }

  if (studentMode) {
    root.querySelector('#predict-btn')?.addEventListener('click', async event => {
      const button = event.currentTarget;
      const output = root.querySelector('#prediction-output');
      button.disabled = true; button.textContent = 'Generating…'; output.innerHTML = '';
      try {
        const data = await api('/ml/predict/me', { method: 'POST' });
        const p = data.prediction;
        output.innerHTML = `<div class="prediction-result"><strong>Estimated score: ${esc(p.predictedScore)}%</strong><span>Development support band: ${esc(p.supportBand)}</span><small>${esc(data.disclaimer || '')}</small></div>`;
      } catch (error) { output.innerHTML = `<p class="prediction-error">${esc(error.message)}</p>`; }
      finally { button.disabled = false; button.textContent = 'Generate ML estimate'; }
    });
    const chatForm = root.querySelector('#chat-form');
    chatForm?.addEventListener('submit', async event => {
      event.preventDefault();
      const input = root.querySelector('#chat-question');
      const button = root.querySelector('#chat-send');
      const question = input.value.trim();
      if (!question || button.disabled) return;
      const windowEl = root.querySelector('#chat-window');
      appendMessage(windowEl, 'user', question);
      input.value = ''; button.disabled = true; button.textContent = '…';
      const pending = appendMessage(windowEl, 'assistant', 'Reviewing your records…');
      try {
        const data = await api('/assistant/chat', { method: 'POST', body: { message: question } });
        pending.querySelector('p').textContent = data.answer;
      } catch (error) { pending.querySelector('p').textContent = error.message; }
      finally { button.disabled = false; button.textContent = 'Send'; input.focus(); windowEl.scrollTop = windowEl.scrollHeight; }
    });
  }
}

function appendMessage(container, role, text) {
  const message = document.createElement('div');
  message.className = `chat-message ${role}`;
  const label = document.createElement('span'); label.textContent = role === 'assistant' ? 'AI' : 'You';
  const paragraph = document.createElement('p'); paragraph.textContent = text;
  message.append(label, paragraph); container.append(message); container.scrollTop = container.scrollHeight;
  return message;
}
