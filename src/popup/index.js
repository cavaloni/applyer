import {
  loadResume,
  saveResume,
  loadPreferences,
  savePreferences,
  loadApiConfig,
} from '../common/storage.js';

const statusEl = document.getElementById('status');
const resumeTextarea = document.getElementById('resumeText');
const defaultStyleSelect = document.getElementById('defaultStyle');

const previewSection = document.getElementById('previewSection');
const previewName = document.getElementById('previewName');
const previewHeadline = document.getElementById('previewHeadline');
const previewEmail = document.getElementById('previewEmail');
const previewPhone = document.getElementById('previewPhone');
const previewLinkedin = document.getElementById('previewLinkedin');
const previewSummary = document.getElementById('previewSummary');
const previewSkills = document.getElementById('previewSkills');
const previewExperienceList = document.getElementById('previewExperienceList');

function setStatus(message, isError = false) {
  statusEl.textContent = message;
  statusEl.style.color = isError ? '#c0392b' : '#2a7c26';
  if (!message) return;
  setTimeout(() => {
    statusEl.textContent = '';
  }, 3000);
}

function renderPreview(resume) {
  if (!resume || !resume.rawText) {
    previewSection.hidden = true;
    previewExperienceList.innerHTML = '';
    previewSummary.textContent = '—';
    previewSkills.textContent = '—';
    return;
  }

  previewSection.hidden = false;
  previewName.textContent = resume.identity?.name || '—';
  previewHeadline.textContent = resume.identity?.headline || '—';
  previewEmail.textContent = resume.contact?.email || '—';
  previewPhone.textContent = resume.contact?.phone || '—';
  previewLinkedin.textContent = resume.contact?.linkedin || '—';
  previewSummary.textContent = resume.summary || '—';
  const skills = (resume.skills || []).slice(0, 12).join(', ');
  previewSkills.textContent = skills || '—';

  previewExperienceList.innerHTML = '';
  const experiences = Array.isArray(resume.experiences) ? resume.experiences.slice(0, 3) : [];
  if (!experiences.length) {
    const emptyItem = document.createElement('li');
    emptyItem.textContent = '—';
    previewExperienceList.appendChild(emptyItem);
  } else {
    experiences.forEach((exp) => {
      const li = document.createElement('li');
      const segments = [];
      if (exp.title) segments.push(exp.title);
      if (exp.timeframe) segments.push(`(${exp.timeframe})`);
      li.textContent = segments.join(' ');
      previewExperienceList.appendChild(li);
    });
  }
}

async function hydrate() {
  const resume = await loadResume();
  resumeTextarea.value = resume?.rawText || '';
  renderPreview(resume);

  const prefs = await loadPreferences();
  if (prefs?.defaultStyle) defaultStyleSelect.value = prefs.defaultStyle;
}

async function handleSaveResume() {
  const rawText = resumeTextarea.value.trim();
  await saveResume(rawText);
  const resume = await loadResume();
  renderPreview(resume);
  setStatus('Résumé saved.');
}

async function handleClearResume() {
  resumeTextarea.value = '';
  await saveResume('');
  renderPreview(null);
  setStatus('Résumé cleared.');
}

async function handleSaveSettings() {
  await savePreferences({ defaultStyle: defaultStyleSelect.value });
  setStatus('Settings updated.');
}

async function withActiveTab(run) {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) {
    setStatus('No active tab detected.', true);
    return;
  }
  await run(tab);
}

function requestFill(type) {
  withActiveTab(async (tab) => {
    await chrome.tabs.sendMessage(tab.id, { type });
  });
}

hydrate();

document.getElementById('saveResume').addEventListener('click', handleSaveResume);

document.getElementById('clearResume').addEventListener('click', handleClearResume);

document.getElementById('saveSettings').addEventListener('click', handleSaveSettings);

document.getElementById('fillAll').addEventListener('click', () => requestFill('form:fillAll'));

document.getElementById('clearAll').addEventListener('click', () => requestFill('form:undo'));
