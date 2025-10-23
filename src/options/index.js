import { loadResume, saveResume, loadPreferences, savePreferences } from '../common/storage.js';

const resumeRaw = document.getElementById('resumeRaw');
const structuredOutput = document.getElementById('structuredOutput');
const statusEl = document.getElementById('status');
const styleSelect = document.getElementById('styleSelect');

function setStatus(text, isError = false) {
  statusEl.textContent = text;
  statusEl.style.color = isError ? '#c0392b' : '#2a7c26';
  if (!text) return;
  setTimeout(() => {
    statusEl.textContent = '';
  }, 3000);
}

async function refresh() {
  const resume = await loadResume();
  resumeRaw.value = resume?.rawText || '';
  structuredOutput.textContent = resume ? JSON.stringify(resume, null, 2) : 'No résumé stored.';
  const prefs = await loadPreferences();
  if (prefs?.defaultStyle) styleSelect.value = prefs.defaultStyle;
}

async function exportResume() {
  const blob = new Blob([resumeRaw.value], { type: 'text/plain' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = 'resume.txt';
  anchor.click();
  URL.revokeObjectURL(url);
  setStatus('Exported.');
}

async function deleteResume() {
  await saveResume('');
  resumeRaw.value = '';
  structuredOutput.textContent = 'No résumé stored.';
  setStatus('Deleted résumé data.');
}

async function savePrefs() {
  await savePreferences({ defaultStyle: styleSelect.value });
  setStatus('Preferences saved.');
}

refresh();

document.getElementById('refresh').addEventListener('click', refresh);

document.getElementById('export').addEventListener('click', exportResume);

document.getElementById('delete').addEventListener('click', deleteResume);

document.getElementById('savePrefs').addEventListener('click', savePrefs);
