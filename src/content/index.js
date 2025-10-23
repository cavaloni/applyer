const FIELD_SELECTOR = 'input, textarea, select';
const FIELD_STATE_KEY = 'applyerInjected';
const FIELD_ATTR = 'data-applyer-selector';
const observerConfig = { childList: true, subtree: true };

const SKIP_TYPES = new Set([
  'hidden',
  'checkbox',
  'radio',
  'submit',
  'reset',
  'button',
  'file',
  'range',
  'color',
  'password',
]);

const FACTUAL_KEYWORDS = [
  'name',
  'first name',
  'last name',
  'full name',
  'email',
  'e-mail',
  'phone',
  'mobile',
  'linkedin',
  'github',
  'portfolio',
  'website',
  'url',
  'address',
  'city',
  'state',
  'province',
  'postal',
  'zip',
  'country',
  'location',
  'title',
  'role',
  'company',
  'employer',
  'organization',
  'current company',
  'current employer',
  'salary',
  'compensation',
  'pronoun',
];

const NARRATIVE_KEYWORDS = [
  'why',
  'describe',
  'tell',
  'motivation',
  'excited',
  'interest',
  'strength',
  'weakness',
  'story',
  'culture',
  'values',
  'impact',
  'challenge',
  'contribution',
  'cover letter',
  'summary',
  'statement',
  'goals',
  'passion',
  'experience',
  'achievements',
  'background',
  'introduction',
  'mission',
  'vision',
  'diversity',
  'inclusion',
  'fit',
  'alignment',
  'team',
  'values',
  'aspiration',
];

const STYLE_OPTIONS = ['simple', 'confident', 'friendly', 'creative', 'formal'];

const fieldRegistry = new Map();
let fieldCounter = 0;
let defaultStyle = 'simple';
let styleMenuState = null;

function ensureSelector(element) {
  if (!element.hasAttribute(FIELD_ATTR)) {
    fieldCounter += 1;
    element.setAttribute(FIELD_ATTR, `applyer-field-${fieldCounter}`);
  }
  return element.getAttribute(FIELD_ATTR);
}

function extractLabel(element) {
  const ariaLabel = element.getAttribute('aria-label');
  if (ariaLabel) return ariaLabel.trim();
  const placeholder = element.getAttribute('placeholder');
  if (placeholder) return placeholder.trim();
  const id = element.id;
  if (id) {
    const label = document.querySelector(`label[for="${CSS.escape(id)}"]`);
    if (label) return label.textContent.trim();
  }
  let previous = element.previousElementSibling;
  while (previous) {
    if (previous.tagName === 'LABEL' || previous.matches('p,span,div,strong,h1,h2,h3')) {
      const content = previous.textContent.trim();
      if (content) return content;
    }
    previous = previous.previousElementSibling;
  }
  const container = element.closest('label,fieldset');
  if (container) return container.textContent.trim();
  return '';
}

function detectLimit(element) {
  const maxLength = element.getAttribute('maxlength');
  if (maxLength) return { type: 'characters', value: Number(maxLength) };
  const words = element.getAttribute('data-word-limit') || element.dataset.wordLimit;
  if (words) return { type: 'words', value: Number(words) };
  const describedBy = element.getAttribute('aria-describedby');
  if (describedBy) {
    const ids = describedBy.split(' ');
    for (const id of ids) {
      const described = document.getElementById(id);
      if (!described) continue;
      const match = described.textContent.match(/(\d+)\s*(words|characters?)/i);
      if (match) {
        const [, value, kind] = match;
        return {
          type: kind.toLowerCase().startsWith('word') ? 'words' : 'characters',
          value: Number(value),
        };
      }
    }
  }
  return null;
}

function shouldSkipField(element) {
  const tag = element.tagName.toLowerCase();
  const type = (element.type || tag).toLowerCase();
  if (element.disabled || element.readOnly) return true;
  if (SKIP_TYPES.has(type)) return true;
  if (tag === 'select') return true;
  if (type === 'number') return true;
  return false;
}

function classifyField(element, label, limit) {
  const tag = element.tagName.toLowerCase();
  const type = (element.type || tag).toLowerCase();
  const lowerLabel = (label || '').toLowerCase();

  if (type === 'textarea') return 'narrative';
  if (NARRATIVE_KEYWORDS.some((keyword) => lowerLabel.includes(keyword))) return 'narrative';
  if (lowerLabel.endsWith('?')) return 'narrative';
  if (limit?.type === 'words' && limit.value && limit.value > 60) return 'narrative';
  if (limit?.type === 'characters' && limit.value && limit.value > 600) return 'narrative';

  if (type === 'email' || type === 'tel' || type === 'url') return 'factual';
  if (FACTUAL_KEYWORDS.some((keyword) => lowerLabel.includes(keyword))) return 'factual';
  if (limit?.type === 'characters' && limit.value && limit.value <= 160) return 'factual';
  if (limit?.type === 'words' && limit.value && limit.value <= 40) return 'factual';
  if (lowerLabel && lowerLabel.split(' ').length <= 6 && !lowerLabel.includes('?')) return 'factual';

  if (type === 'text') return 'factual';
  return 'narrative';
}

function gatherFieldMetadata(element) {
  const label = extractLabel(element);
  const limit = detectLimit(element);
  const type = (element.type || element.tagName).toLowerCase();
  const category = classifyField(element, label, limit);
  const selector = `[${FIELD_ATTR}="${ensureSelector(element)}"]`;
  return { selector, label, limit, type, category };
}

function buildControlPanel() {
  const root = document.createElement('div');
  root.className = 'applyer-controls';
  root.innerHTML = `
    <button data-action="retry" type="button">Retry</button>
    <button data-action="rewrite" type="button">Rewrite</button>
    <button data-action="style" type="button">Style</button>
    <button data-action="clear" type="button">Clear</button>
  `;
  return root;
}

function markFilled(element, filled) {
  element.classList.toggle('applyer-filled', Boolean(filled));
}

function clearError(element) {
  element.classList.remove('applyer-error');
  element.removeAttribute('data-applyer-error');
}

function indicateError(element, message) {
  element.classList.add('applyer-error');
  element.setAttribute('data-applyer-error', message || 'Unable to generate response.');
}

function setLoadingState(element, loading) {
  const record = fieldRegistry.get(element);
  if (!record) return;
  if (loading) {
    element.classList.add('applyer-loading');
  } else {
    element.classList.remove('applyer-loading');
  }
  record.controls.querySelectorAll('button').forEach((button) => {
    button.disabled = loading;
  });
}

async function pushHistory(entries) {
  if (!entries?.length) return;
  await chrome.runtime.sendMessage({ type: 'history:push', snapshot: { entries } });
}

function captureSnapshot(elements) {
  return elements.map((element) => {
    const metadata = fieldRegistry.get(element)?.metadata || gatherFieldMetadata(element);
    return { selector: metadata.selector, value: element.value };
  });
}

async function applyFills(fills = []) {
  const entries = fills.filter(Boolean);
  if (!entries.length) return;
  const elements = entries
    .map((fill) => document.querySelector(fill.selector))
    .filter((element) => element instanceof HTMLElement);
  if (!elements.length) return;
  await pushHistory(captureSnapshot(elements));
  entries.forEach((fill) => {
    const element = document.querySelector(fill.selector);
    if (!element) return;
    if ('value' in fill) {
      element.value = fill.value;
      element.dispatchEvent(new Event('input', { bubbles: true }));
      clearError(element);
      markFilled(element, Boolean(fill.value));
    }
  });
}

async function refillFactualField(element) {
  const record = fieldRegistry.get(element);
  if (!record) return;
  const response = await chrome.runtime.sendMessage({ type: 'form:fillAll', fields: [record.metadata] });
  if (response?.fills?.length) {
    await applyFills(response.fills);
    if (response.style) updateDefaultStyle(response.style);
  }
}

async function generateForField(element, { mode = 'fill', style } = {}) {
  const record = fieldRegistry.get(element);
  if (!record) return;
  const metadata = record.metadata;
  const category = metadata.category;
  if (category === 'factual') {
    await refillFactualField(element);
    return;
  }

  const chosenStyle = style || defaultStyle;
  closeStyleMenu();
  setLoadingState(element, true);
  try {
    const response = await chrome.runtime.sendMessage({
      type: 'field:generate',
      field: { ...metadata, value: element.value },
      mode,
      style: chosenStyle,
    });
    if (response?.ok && response.value) {
      await applyFills([{ selector: metadata.selector, value: response.value }]);
    } else if (response?.error) {
      indicateError(element, response.error);
      console.warn('Applyer generation failed:', response.error);
    }
  } catch (error) {
    indicateError(element, error.message);
    console.error('Applyer generation error:', error);
  } finally {
    setLoadingState(element, false);
  }
}

function updateDefaultStyle(style) {
  if (STYLE_OPTIONS.includes(style)) {
    defaultStyle = style;
  }
}

function handleStyleMenuOutside(event) {
  if (!styleMenuState) return;
  if (styleMenuState.menu.contains(event.target)) return;
  if (styleMenuState.element === event.target) return;
  closeStyleMenu();
}

function closeStyleMenu() {
  if (!styleMenuState) return;
  styleMenuState.menu.remove();
  document.removeEventListener('click', handleStyleMenuOutside, true);
  styleMenuState = null;
}

function openStyleMenu(element) {
  const record = fieldRegistry.get(element);
  if (!record) return;
  closeStyleMenu();
  const menu = document.createElement('div');
  menu.className = 'applyer-style-menu';
  STYLE_OPTIONS.forEach((style) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.style = style;
    button.textContent = style.charAt(0).toUpperCase() + style.slice(1);
    if (style === defaultStyle) button.classList.add('active');
    button.addEventListener('click', async (event) => {
      event.stopPropagation();
      updateDefaultStyle(style);
      await generateForField(element, { mode: 'rewrite', style });
      closeStyleMenu();
    });
    menu.appendChild(button);
  });
  record.wrapper.appendChild(menu);
  styleMenuState = { menu, element };
  window.setTimeout(() => {
    document.addEventListener('click', handleStyleMenuOutside, true);
  }, 0);
}

function attachControls(element) {
  if (shouldSkipField(element)) return;
  const metadata = gatherFieldMetadata(element);
  if (metadata.category === 'ignore') return;

  if (element.dataset[FIELD_STATE_KEY]) {
    const record = fieldRegistry.get(element);
    if (record) record.metadata = metadata;
    return;
  }

  ensureSelector(element);
  const controls = buildControlPanel();
  controls.addEventListener('click', async (event) => {
    const action = event.target?.dataset?.action;
    if (!action) return;
    event.stopPropagation();
    switch (action) {
      case 'retry':
        await generateForField(element, { mode: 'fill' });
        break;
      case 'rewrite':
        await generateForField(element, { mode: 'rewrite' });
        break;
      case 'style':
        if (styleMenuState?.element === element) {
          closeStyleMenu();
        } else {
          openStyleMenu(element);
        }
        break;
      case 'clear':
        await pushHistory([{ selector: metadata.selector, value: element.value }]);
        element.value = '';
        element.dispatchEvent(new Event('input', { bubbles: true }));
        markFilled(element, false);
        clearError(element);
        break;
      default:
        break;
    }
  });
  const wrapper = document.createElement('span');
  wrapper.className = 'applyer-wrapper';
  element.insertAdjacentElement('afterend', wrapper);
  wrapper.appendChild(controls);
  element.dataset[FIELD_STATE_KEY] = '1';
  element.addEventListener('input', () => {
    markFilled(element, Boolean(element.value));
    clearError(element);
  });
  fieldRegistry.set(element, { controls, metadata, wrapper });
}

function scanAndInject() {
  document.querySelectorAll(FIELD_SELECTOR).forEach((field) => attachControls(field));
}

const observer = new MutationObserver(() => {
  scanAndInject();
});

async function handleFillAllRequest() {
  const factualFields = [];
  const narrativeEntries = [];
  fieldRegistry.forEach((record, element) => {
    if (!record?.metadata) return;
    if (record.metadata.category === 'factual') {
      factualFields.push(record.metadata);
    } else if (record.metadata.category === 'narrative') {
      narrativeEntries.push({ element, metadata: record.metadata });
    }
  });

  if (factualFields.length) {
    const response = await chrome.runtime.sendMessage({ type: 'form:fillAll', fields: factualFields });
    if (response?.fills?.length) {
      await applyFills(response.fills);
    }
    if (response?.style) updateDefaultStyle(response.style);
  }

  for (const entry of narrativeEntries) {
    await generateForField(entry.element, { mode: 'fill' });
  }
}

async function handleUndo() {
  const response = await chrome.runtime.sendMessage({ type: 'history:pop' });
  const snapshot = response?.snapshot;
  if (!snapshot?.entries?.length) return;
  snapshot.entries.forEach((entry) => {
    const element = document.querySelector(entry.selector);
    if (!element) return;
    element.value = entry.value;
    element.dispatchEvent(new Event('input', { bubbles: true }));
    markFilled(element, Boolean(entry.value));
    clearError(element);
  });
}

async function hydratePreferences() {
  try {
    const data = await chrome.runtime.sendMessage({ type: 'storage:get', keys: ['userPreferences'] });
    const style = data?.userPreferences?.defaultStyle;
    if (style) updateDefaultStyle(style);
  } catch (error) {
    console.warn('Applyer: unable to load preferences', error);
  }
}

function init() {
  hydratePreferences();
  scanAndInject();
  if (document.body) observer.observe(document.body, observerConfig);
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message?.type) return;
  switch (message.type) {
    case 'field:fill':
      applyFills([{ selector: message.selector, value: message.value }]).then(() => {
        sendResponse?.({ ok: true });
      });
      return true;
    case 'form:fillAll':
      handleFillAllRequest().then(() => {
        sendResponse?.({ ok: true });
      });
      return true;
    case 'form:undo':
      handleUndo().then(() => {
        sendResponse?.({ ok: true });
      });
      return true;
    default:
      break;
  }
});
