import { generateFieldResponse } from './llm.js';

const tabFieldHistory = new Map();

function pushFieldState(tabId, payload) {
  if (!tabFieldHistory.has(tabId)) tabFieldHistory.set(tabId, []);
  tabFieldHistory.get(tabId).push(payload);
}

function popFieldState(tabId) {
  const history = tabFieldHistory.get(tabId);
  if (!history || history.length === 0) return null;
  return history.pop();
}

function extractFacts(resumeData = null) {
  if (!resumeData) {
    return {
      name: '',
      headline: '',
      email: '',
      phone: '',
      linkedin: '',
      summary: '',
      skills: [],
      experiences: [],
    };
  }

  const { identity = {}, contact = {}, summary = '', skills = [], experiences = [], rawText = '' } = resumeData;
  const facts = {
    name: identity.name || '',
    headline: identity.headline || '',
    email: contact.email || '',
    phone: contact.phone || '',
    linkedin: contact.linkedin || contact.otherLinks?.[0] || '',
    summary,
    skills,
    experiences,
  };

  if (!facts.email || !facts.phone || !facts.linkedin || !facts.name) {
    const fallbackText = rawText || '';
    if (!facts.email) {
      const emailMatch = fallbackText.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
      facts.email = emailMatch ? emailMatch[0] : '';
    }
    if (!facts.phone) {
      const phoneMatch = fallbackText.match(/\+?\d[\d\s().-]{7,}/);
      facts.phone = phoneMatch ? phoneMatch[0] : '';
    }
    if (!facts.linkedin) {
      const linkedinMatch = fallbackText.match(/https?:\/\/(?:www\.)?linkedin\.com\/[\w\-\/]+/i);
      facts.linkedin = linkedinMatch ? linkedinMatch[0] : '';
    }
    if (!facts.name) {
      const lines = fallbackText.split(/\n+/).map((line) => line.trim()).filter(Boolean);
      facts.name = lines[0] || '';
    }
  }

  return facts;
}

function applyLimit(value, limit) {
  if (!limit || !value) return value;
  if (limit.type === 'characters' && limit.value) {
    return value.slice(0, limit.value);
  }
  if (limit.type === 'words' && limit.value) {
    const words = value.split(/\s+/);
    if (words.length <= limit.value) return value;
    return words.slice(0, limit.value).join(' ');
  }
  return value;
}

function pickFact(field, facts) {
  const label = (field.label || '').toLowerCase();
  const type = (field.type || '').toLowerCase();
  if (!label && !type) return '';

  if (label.includes('email') || type === 'email') return facts.email;
  if (label.includes('phone') || label.includes('mobile') || type === 'tel') return facts.phone;
  if (label.includes('name')) return facts.name;
  if (label.includes('linkedin')) return facts.linkedin;
  if (label.includes('portfolio') || label.includes('website')) return facts.linkedin;
  if (label.includes('headline') || label.includes('title')) {
    if (facts.headline) return facts.headline;
    const firstExperience = facts.experiences?.[0];
    if (firstExperience?.title) return firstExperience.title;
  }
  if (label.includes('summary')) return facts.summary;
  if (label.includes('skill')) {
    if (Array.isArray(facts.skills) && facts.skills.length) {
      return facts.skills.slice(0, 10).join(', ');
    }
  }
  if (label.includes('company') || label.includes('employer')) {
    const firstExperience = facts.experiences?.[0];
    if (firstExperience?.title) {
      const parts = firstExperience.title.split('@');
      if (parts.length > 1) return parts.pop().trim();
    }
  }
  return '';
}

async function loadCoreState() {
  const { resumeData = null, userPreferences = {}, apiCredentials = {} } = await chrome.storage.local.get([
    'resumeData',
    'userPreferences',
    'apiCredentials',
  ]);
  return { resumeData, userPreferences, apiConfig: apiCredentials };
}

async function buildFills(fields = []) {
  const { resumeData, userPreferences } = await loadCoreState();

  const facts = extractFacts(resumeData);
  const fills = [];

  fields.forEach((field) => {
    const fact = pickFact(field, facts);
    if (!fact) return;
    fills.push({ selector: field.selector, value: applyLimit(fact, field.limit) });
  });

  return { fills, style: userPreferences?.defaultStyle || 'simple' };
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  const { type } = message || {};
  if (!type) return;

  switch (type) {
    case 'storage:get':
      chrome.storage.local.get(message.keys || null).then(sendResponse);
      return true;
    case 'storage:set':
      chrome.storage.local.set(message.data || {}).then(() => sendResponse({ ok: true }));
      return true;
    case 'history:push':
      if (sender.tab) pushFieldState(sender.tab.id, message.snapshot);
      sendResponse({ ok: true });
      return true;
    case 'history:pop': {
      if (!sender.tab) {
        sendResponse({ snapshot: null });
        return true;
      }
      const snapshot = popFieldState(sender.tab.id);
      sendResponse({ snapshot });
      return true;
    }
    case 'form:fillAll':
      buildFills(message.fields).then((payload) => sendResponse(payload));
      return true;
    case 'field:generate': {
      loadCoreState()
        .then(async ({ resumeData, userPreferences, apiConfig }) => {
          const style = message.style || userPreferences?.defaultStyle || 'simple';
          const mode = message.mode || 'fill';
          if (!apiConfig?.endpoint || !apiConfig?.key) {
            return { ok: false, error: 'Missing API configuration' };
          }
          try {
            const value = await generateFieldResponse({
              field: message.field,
              resume: resumeData,
              style,
              mode,
              apiConfig,
            });
            return { ok: true, value };
          } catch (error) {
            return { ok: false, error: error.message };
          }
        })
        .then(sendResponse);
      return true;
    }
    case 'resume:clear':
      chrome.storage.local.remove(['resumeData']).then(() => sendResponse({ ok: true }));
      return true;
    default:
      sendResponse({ ok: false, error: 'Unknown message type' });
  }
});

chrome.tabs.onRemoved.addListener((tabId) => {
  tabFieldHistory.delete(tabId);
});
