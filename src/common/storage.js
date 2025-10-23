import { parseResume } from './resumeParser.js';
import { AI_CONFIG } from './config.js';

export const STORAGE_KEYS = {
  resume: 'resumeData',
  preferences: 'userPreferences',
  apiKey: 'apiCredentials',
};

export async function loadResume() {
  const { [STORAGE_KEYS.resume]: resume } = await chrome.storage.local.get(STORAGE_KEYS.resume);
  return resume || null;
}

export async function saveResume(rawInput) {
  const rawText = typeof rawInput === 'string' ? rawInput : rawInput?.rawText || '';
  const parsed = parseResume(rawText);
  await chrome.storage.local.set({ [STORAGE_KEYS.resume]: parsed });
}

export async function loadPreferences() {
  const { [STORAGE_KEYS.preferences]: prefs } = await chrome.storage.local.get(STORAGE_KEYS.preferences);
  return prefs || {};
}

export async function savePreferences(prefs) {
  await chrome.storage.local.set({ [STORAGE_KEYS.preferences]: prefs });
}

export async function loadApiConfig() {
  return AI_CONFIG;
}

export async function saveApiConfig(config) {
  // No-op since we're using hardcoded values
  return;
}
