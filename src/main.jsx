import React, { useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './style.css';
import { extractResumeProfile, splitHighlightedText } from './candidatePresentation.js';
import { analyzeCandidate } from '../shared/matching.js';
import { buildCandidateCsv } from './exportCandidates.js';

const SAMPLE = [
  { name: 'Maya Chen', filename: 'synthetic_maya_chen.pdf', text: 'Maya Chen\nSenior Product Engineer\n8 years experience building React and TypeScript interfaces, Node.js services and SQL data products. Led a team of 5 engineers. Bachelor degree in Computer Science. Improved platform performance by 40%.', status: 'Review' },
  { name: 'Jordan Patel', filename: 'synthetic_jordan_patel.docx', text: 'Jordan Patel\nFull Stack Developer\n5 years experience in React, JavaScript, Node.js, REST APIs and PostgreSQL. Built analytics dashboards and worked with product teams. Bachelor of Science in Software Engineering.', status: 'Review' },
  { name: 'Alex Rivera', filename: 'synthetic_alex_rivera.pdf', text: 'Alex Rivera\nSoftware Developer\n2 years experience writing Python and SQL for data analysis. Familiar with web development and React projects. Master degree in Information Systems.', status: 'Review' }
];
const initialJD = 'Senior Product Engineer\n\nWe are looking for an engineer with 5+ years experience building user-facing products with React, TypeScript, Node.js and SQL. You will collaborate with product and design, mentor teammates, and improve product performance. Bachelor degree in Computer Science or equivalent experience.';
async function api(path, options = {}, token) {
  const headers = new Headers(options.headers || {});
  if (token) headers.set('Authorization', `Bearer ${token}`);
  const response = await fetch(`/api${path}`, { ...options, headers });
  let data = {};
  try { data = await response.json(); } catch { /* keep a generic status error for non-JSON responses */ }
  if (!response.ok) throw new Error(data.error || `Request failed (${response.status}).`);
  return data;
}
function EvidenceLines({ items }) {
  if (!items?.length) return null;
  return <ul className="proof-list">{items.map((item, index) => <li key={`${item.lineStart}-${index}`}><span className="proof-location">{item.lineStart === item.lineEnd ? `Resume line ${item.lineStart}` : `Resume lines ${item.lineStart}-${item.lineEnd}`}</span><blockquote>{splitHighlightedText(item.quote, item.terms || []).map((part, partIndex) => part.matched ? <mark className="evidence-highlight" key={partIndex}>{part.text}</mark> : <React.Fragment key={partIndex}>{part.text}</React.Fragment>)}</blockquote></li>)}</ul>;
}
function CandidateMatchDetails({ candidate }) {
  const positive = candidate.skillMatches.filter(item => item.status === 'exact' || item.status === 'equivalent');
  const related = candidate.skillMatches.filter(item => item.status === 'related');
  const educationLabel = { exact: 'Requirement evidenced', equivalent_experience: 'Equivalent experience evidenced', related: 'Related degree evidence', missing: 'Not evidenced in resume', not_required: 'No education requirement stated' }[candidate.education.status];
  const labels = { skills: 'Skills', experience: 'Experience', education: 'Education' };
  const displayPercent = value => value === null || value === undefined ? 'Not scored' : `${value}%`;
  const displayPoints = value => value === null || value === undefined ? '—' : `${value.toFixed(2)} pts`;
  const proofGroups = new Map();
  const proofSources = [...candidate.skillMatches.flatMap(item => item.evidence), ...candidate.experience.evidence, ...candidate.education.evidence, ...candidate.unscoredRequirements.flatMap(item => item.evidence)];
  proofSources.forEach(item => {
    const key = `${item.lineStart}:${item.lineEnd}:${item.quote.toLowerCase()}`;
    const group = proofGroups.get(key) || { ...item, terms: [] };
    proofGroups.set(key, { ...group, terms: [...new Set([...group.terms, ...(item.terms || [])])] });
  });
  const shownProof = new Set();
  const uniqueProof = items => items.filter(item => {
    const key = `${item.lineStart}:${item.lineEnd}:${item.quote.toLowerCase()}`;
    if (shownProof.has(key)) return false;
    shownProof.add(key);
    return true;
  }).map(item => proofGroups.get(`${item.lineStart}:${item.lineEnd}:${item.quote.toLowerCase()}`) || item);
  return <div className="match-details">
    <section className="score-transparency"><b>{candidate.score === null ? 'Not scored' : `${candidate.score}% weighted score`}</b><span>{candidate.scoringMessage}</span><small>{Object.entries(candidate.breakdown.components).filter(([, value]) => value.percent !== null).map(([key, value]) => `${labels[key]} ${value.percent}% × ${value.weight}% = ${displayPoints(value.weightedContribution)}`).join(' · ')}{candidate.score !== null ? ` · Total before rounding: ${candidate.breakdown.unroundedScore.toFixed(2)}%` : ''}</small></section>
    <section className="match-section"><h4>Skills <small>{displayPercent(candidate.breakdown.components.skills.percent)} · {candidate.breakdown.components.skills.weight}% weight · {displayPoints(candidate.breakdown.components.skills.weightedContribution)}</small></h4>{positive.length ? <ul className="match-list">{positive.map(item => <li key={item.requirement}><div><b>{item.requirement}</b><span className="match-type">{item.status === 'exact' ? 'Exact match' : 'Equivalent term'}</span></div><EvidenceLines items={uniqueProof(item.evidence)}/></li>)}</ul> : <p className="muted-note">No exact or equivalent skill evidence found.</p>}</section>
    {related.length > 0 && <section className="match-section related-section"><h4>Related skill evidence <small>0.5 partial credit each</small></h4><ul className="match-list">{related.map(item => <li key={item.requirement}><div><b>{item.requirement}</b><span className="match-type">Related: {item.relatedSkill}</span></div><p>{item.explanation}</p><EvidenceLines items={uniqueProof(item.evidence)}/></li>)}</ul></section>}
    {candidate.gaps.length > 0 && <section className="match-section gap-section"><h4>Gaps <small>Evidence status</small></h4><ul className="gap-list">{candidate.gaps.map((gap, index) => <li key={`${gap.label}-${index}`}><b>{gap.label}</b><span>{gap.reason}</span></li>)}</ul></section>}
    <section className="match-section criterion-section"><h4>Experience <small>{displayPercent(candidate.breakdown.components.experience.percent)} · {candidate.breakdown.components.experience.weight}% weight · {displayPoints(candidate.breakdown.components.experience.weightedContribution)}</small></h4><p>{candidate.experience.message}</p>{candidate.experience.reviewFlags?.map(flag => <p className="review-flag" key={flag}>Human review: {flag}</p>)}<EvidenceLines items={uniqueProof(candidate.experience.evidence)}/></section>
    <section className="match-section criterion-section"><h4>Education <small>{displayPercent(candidate.breakdown.components.education.percent)} · {candidate.breakdown.components.education.weight}% weight · {displayPoints(candidate.breakdown.components.education.weightedContribution)}</small></h4><p>{educationLabel}{candidate.education.explanation ? ` - ${candidate.education.explanation}` : ''}</p><EvidenceLines items={uniqueProof(candidate.education.evidence)}/></section>
    {candidate.requirements.unrecognizedRequirements.length > 0 && <section className="match-section unscored-section"><h4>Unrecognised JD requirements <small>Not scored</small></h4><ul className="gap-list">{candidate.requirements.unrecognizedRequirements.map((item, index) => <li key={`${item.category}-${item.text}-${index}`}><b>{item.text}</b><span>{item.category} · Outside supported deterministic rules</span></li>)}</ul></section>}
    {candidate.unscoredRequirements.length > 0 && <section className="match-section unscored-section"><h4>JD responsibilities &amp; soft skills <small>Not scored</small></h4><ul className="unscored-list">{candidate.unscoredRequirements.map((item, index) => <li key={`${item.category}-${item.label}-${index}`}><div><b>{item.label}</b><span className={item.status === 'evidenced' ? 'evidence-status found' : 'evidence-status'}>{item.reason}</span></div><EvidenceLines items={uniqueProof(item.evidence)}/></li>)}</ul></section>}
  </div>;
}
function App() {
  const [jd, setJd] = useState(() => window.localStorage.getItem('hirepilot.jobDescription') || initialJD), [candidates, setCandidates] = useState([]), [busy, setBusy] = useState(false), [notice, setNotice] = useState(''), [error, setError] = useState(''), [ad, setAd] = useState(''), [platforms, setPlatforms] = useState([]), [weights, setWeights] = useState({ skills: 60, experience: 25, education: 15 });
  const [apiToken, setApiToken] = useState(''), [tokenInput, setTokenInput] = useState('');
  const [files, setFiles] = useState([]);
  useEffect(() => { window.localStorage.setItem('hirepilot.jobDescription', jd); }, [jd]);
  async function connect(event) {
    event.preventDefault(); setError('');
    if (!tokenInput) return setError('Enter your access token.');
    setBusy(true);
    try {
      const rows = await api(`/candidates?jd=${encodeURIComponent(jd)}`, {}, tokenInput);
      setApiToken(tokenInput); setTokenInput(''); setCandidates(rows);
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  }
  async function refresh() { try { setCandidates(await api(`/candidates?jd=${encodeURIComponent(jd)}`, {}, apiToken)); } catch (e) { setError(e.message); } }
  const ranked = useMemo(() => {
    return candidates.map(c => ({ ...analyzeCandidate(c, jd, weights), ...extractResumeProfile(c.text) })).sort((a,b)=>b.score-a.score);
  }, [candidates, jd, weights]);
  async function upload() { if (!files.length) return setError('Select one or more resumes first.'); setBusy(true); setError(''); try { const form = new FormData(); files.forEach(f=>form.append('resumes',f)); const result=await api('/candidates',{method:'POST',body:form},apiToken); setNotice(result.failures?.length ? `${result.message} ${result.failures.map(item => `${item.filename}: ${item.error}`).join(' ')}` : result.message); setFiles([]); await refresh(); } catch(e) { setError(e.message); } finally { setBusy(false); } }
  async function addSamples() { setBusy(true); try {
      // Synthetic profiles stay local to the demo UI so they never masquerade as uploaded documents.
      setCandidates(prev=>[...prev,...SAMPLE.map((c,i)=>({...c,id:`sample-${Date.now()}-${i}`}))]); setNotice('Added 3 clearly labelled synthetic profiles.');
    } finally { setBusy(false); } }
  async function status(c, next) { if (String(c.id).startsWith('sample-')) return setCandidates(prev=>prev.map(x=>x.id===c.id?{...x,status:next}:x)); try { await api(`/candidates/${c.id}`,{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({status:next})},apiToken); await refresh(); } catch(e){setError(e.message);} }
  async function generate() {
    setBusy(true);
    setError('');
    setNotice('');
    setAd('');
    setPlatforms([]);
    try {
      if (jd.trim().length < 40) throw new Error('Add a fuller job description (at least 40 characters).');
      const result = await api('/jobs/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ jd })
      }, apiToken);
      if (typeof result.advertisement !== 'string' || !result.advertisement.trim()) {
        throw new Error('The server responded, but no job ad was returned. Please try again.');
      }
      setAd(result.advertisement);
      setPlatforms(Array.isArray(result.platforms) ? result.platforms : []);
      setNotice('Job ad generated successfully. Scroll down to review and copy it.');
      requestAnimationFrame(() => document.querySelector('.ad-studio-main .ad-result')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }));
    } catch (e) {
      setError(e.message || 'Job ad generation failed. Please try again.');
    } finally {
      setBusy(false);
    }
  }
  function exportCSV() { const csv=buildCandidateCsv(ranked); const a=document.createElement('a'); a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv'})); a.download='hirepilot-candidates.csv'; a.click(); URL.revokeObjectURL(a.href); }
  const shortlisted=ranked.filter(c=>c.status==='Shortlisted').length;
  const today = new Intl.DateTimeFormat('en', { weekday:'long', month:'long', day:'numeric', year:'numeric' }).format(new Date()).toUpperCase();
  if (!apiToken) return <main className="auth-gate"><form className="auth-card" onSubmit={connect}><div className="brand"><div className="brandmark">H</div><span>HirePilot <b>AI</b></span></div><h1>Connect to your workspace</h1><p>Enter the demo access token provided by your workspace administrator.</p><label htmlFor="api-token">Access token</label><input id="api-token" type="password" autoComplete="current-password" value={tokenInput} onChange={event=>setTokenInput(event.target.value)} required/><button className="button dark full" disabled={busy}>{busy?'Connecting…':'Connect'}</button><small>The token remains in this tab’s memory and is cleared when you reload.</small>{error&&<p className="auth-error" role="alert">{error}</p>}</form></main>;
  return <div className="app"><aside className="sidebar"><div className="brand"><div className="brandmark">H</div><span>HirePilot <b>AI</b></span></div><div className="workspace"><small>WORKSPACE</small><button className="nav active" onClick={()=>window.scrollTo({top:0,behavior:"smooth"})}>▦ <span>Overview</span></button><button className="nav" onClick={()=>document.getElementById("talent-pool")?.scrollIntoView({behavior:"smooth",block:"start"})}>◈ <span>Talent pool</span></button><button className="nav" onClick={()=>document.getElementById("job-descriptions")?.scrollIntoView({behavior:"smooth",block:"start"})}>▤ <span>Job descriptions</span></button><div className="side-bottom"><div className="avatar">SK</div><div><strong>Sarah Kim</strong><small>Talent partner</small></div><span className="dots">···</span></div></div></aside>
    <main><header><div><small>{today}</small><h1>Good morning, Sarah <span>✳</span></h1><p>Here’s your hiring snapshot for today.</p></div><button className="userpic">SK</button></header>
      <section className="stats"><div className="stat"><span>Resumes screened</span><strong>{ranked.length}</strong><small className="muted">Across this role</small><i>▤</i></div><div className="stat"><span>Shortlisted</span><strong>{shortlisted}</strong><small className="green">Ready for review</small><i>✧</i></div><div className="stat"><span>Top weighted score</span><strong>{ranked.find(candidate => candidate.score !== null)?.score ?? '—'}{ranked.some(candidate => candidate.score !== null) && <em>%</em>}</strong><small className="muted">Scored criteria only</small><i>↗</i></div><div className="stat"><span>Role in progress</span><strong className="role-stat">Product Engineer</strong><small className="muted">Updated just now</small><i>⌘</i></div></section>
      <div className="layout"><div className="primary"><section id="job-descriptions" className="card jd-card"><div className="section-title"><div><div className="eyebrow">01 / ROLE SETUP</div><h2>Job description</h2></div><span className="saved">● Saved</span></div><label className="field-label">Paste your job description</label><textarea value={jd} onChange={e=>setJd(e.target.value)} rows="5"/><div className="jd-footer"><span>✧ Weighted score covers skills, experience &amp; education; responsibilities and soft skills are displayed separately, not scored</span><button className="button dark" onClick={()=>refresh()}>↻ Analyze against JD</button></div></section>
      <section className="card ad-studio-main"><div className="section-title"><div><div className="eyebrow">02 / JOB CAMPAIGN</div><h2>Job Ad Studio</h2></div><span className="saved">Ready to generate</span></div><p className="ad-studio-intro">Turn the saved job description into a publication-ready hiring ad and channel recommendations.</p><button className="button dark" onClick={generate} disabled={busy}>{busy?'Generating…':'✧ Generate job ad'}</button>{ad&&<div className="ad-result"><h3>{ad.split('\n')[0]}</h3><pre>{ad}</pre><b>Recommended platforms</b><div className="platforms">{platforms.map(p=><span key={p}>{p}</span>)}</div><button className="button light" onClick={()=>navigator.clipboard.writeText(ad)}>Copy job ad</button></div>}</section>
      <section className="card upload-card"><div className="section-title"><div><div className="eyebrow">02 / CANDIDATE INTAKE</div><h2>Resume batch</h2></div><span className="filetypes">PDF, DOCX · up to 5MB each</span></div><div className="upload-row"><label className="drop"><input type="file" multiple accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document" onChange={e=>setFiles([...e.target.files])}/><span className="upload-icon">↑</span><span><b>{files.length ? `${files.length} files selected` : 'Drop resumes here or browse'}</b><small>Upload up to 25 resumes at once</small></span></label><button className="button primary-btn" onClick={upload} disabled={busy}>{busy?'Working…':'Analyze resumes ↗'}</button></div><div className="upload-hint">Only PDF and DOCX resumes are accepted</div></section>
      <section id="talent-pool" className="card candidates-card"><div className="section-title candidate-head"><div><div className="eyebrow">03 / MATCH RESULTS</div><h2>Ranked candidates <span className="count">{ranked.length}</span></h2></div><div className="action-group"><button className="button light" onClick={addSamples}>＋ Add sample profiles</button><button className="button light" onClick={exportCSV}>↓ Export CSV</button></div></div><div className="table-scroll"><table><thead><tr><th>CANDIDATE</th><th>WEIGHTED SCORE</th><th>STRENGTHS &amp; GAPS</th><th>STATUS</th><th></th></tr></thead><tbody>{ranked.map((c,i)=><tr key={c.id}><td><div className="person"><div className={`initial init${i%4}`}>{c.displayName.split(' ').map(x=>x[0]).join('').slice(0,2)}</div><div className="person-copy"><b>{c.displayName}</b><small className="role-line">{c.role}</small><small className="filename-line">{String(c.id).startsWith('sample-')?'Synthetic sample · ':'Original file · '}{c.filename}</small></div></div></td><td><div className="score"><strong>{c.score === null ? 'Not scored' : `${c.score}%`}</strong><small>{c.scoringStatus === 'partial' ? 'Partial · supported criteria' : c.score === null ? 'No supported score' : 'Scored criteria only'}</small><div className="bar"><i style={{width:`${Math.min(c.score ?? 0,100)}%`}}/></div></div></td><td><CandidateMatchDetails candidate={c}/></td><td><select value={c.status||'Review'} onChange={e=>status(c,e.target.value)}><option>Review</option><option>Shortlisted</option><option>Passed</option></select></td><td><button className="more" onClick={()=>status(c,c.status==='Shortlisted'?'Review':'Shortlisted')} title="Toggle shortlist">♡</button></td></tr>)}</tbody></table>{!ranked.length&&<div className="empty">No candidates yet. Upload a resume batch or add synthetic profiles to explore the dashboard.</div>}</div><div className="privacy">ⓘ Scores use role-related text only. Protected characteristics are excluded. Missing or unreadable resume details are not inferred.</div></section></div>
      <aside className="rightcol"><section className="card config"><div className="eyebrow">MATCH SETTINGS</div><h2>Scoring weights</h2><p>Adjust what matters most for this role.</p>{Object.entries(weights).map(([key,val])=><label className="weight" key={key}><span>{key[0].toUpperCase()+key.slice(1)} <b>{val}%</b></span><input type="range" min="0" max="100" value={val} onChange={e=>setWeights({...weights,[key]:Number(e.target.value)})}/></label>)}<small className="muted">Weights are normalized automatically.</small></section><section className="card ad-card"><div className="eyebrow">JOB AD STUDIO</div><div className="ad-icon">✧</div><h2>Ready to post?</h2><p>Turn your job description into a polished ad and get channel recommendations.</p><button className="button dark full" onClick={generate} disabled={busy}>Generate job ad ↗</button>{ad&&<div className="ad-result"><h3>{ad.split('\n')[0]}</h3><pre>{ad}</pre><b>Recommended platforms</b><div className="platforms">{platforms.map(p=><span key={p}>{p}</span>)}</div><button className="button light full" onClick={()=>navigator.clipboard.writeText(ad)}>Copy ad</button></div>}</section><section className="tip"><span>✦</span><div><b>Hiring tip</b><p>Review evidence alongside scores. A high match reflects text overlap and is a decision aid, not a hiring decision.</p></div></section></aside></div>{(error||notice)&&<div className={error?'toast error':'toast'} onClick={()=>{setError('');setNotice('')}}>{error||notice}<button>×</button></div>}<footer>HirePilot AI <span>•</span> Built for thoughtful hiring</footer></main></div>
}
createRoot(document.getElementById('root')).render(<App/>);
