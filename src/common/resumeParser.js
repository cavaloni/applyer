const SECTION_HEADERS = [
  'experience',
  'professional experience',
  'work experience',
  'employment history',
  'education',
  'skills',
  'summary',
  'objective',
  'projects',
  'certifications',
];

function normalize(text = '') {
  return text.replace(/\u00A0/g, ' ').replace(/\s+/g, ' ').trim();
}

function extractContact(rawText) {
  const emailMatch = rawText.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
  const phoneMatch = rawText.match(/\+?\d[\d\s().-]{7,}/);
  const linkedinMatch = rawText.match(/https?:\/\/(?:www\.)?linkedin\.com\/[\w\-\/]+/i);
  const githubMatch = rawText.match(/https?:\/\/(?:www\.)?github\.com\/[\w\-\/]+/i);
  const portfolioLinks = Array.from(
    new Set(
      (rawText.match(/https?:\/\/[^\s]+/g) || []).filter((url) => {
        return !/linkedin\.com/i.test(url) && !/github\.com/i.test(url);
      })
    )
  );
  return {
    email: emailMatch ? normalize(emailMatch[0]) : '',
    phone: phoneMatch ? normalize(phoneMatch[0]) : '',
    linkedin: linkedinMatch ? normalize(linkedinMatch[0]) : '',
    github: githubMatch ? normalize(githubMatch[0]) : '',
    otherLinks: portfolioLinks.map(normalize),
  };
}

function splitSections(rawText) {
  const lines = rawText.split(/\r?\n/);
  const sections = [];
  let current = { title: 'root', content: [] };

  lines.forEach((line) => {
    const trimmed = line.trim();
    if (!trimmed) {
      current.content.push('');
      return;
    }
    const lower = trimmed.toLowerCase();
    if (SECTION_HEADERS.includes(lower)) {
      if (current.content.length) sections.push(current);
      current = { title: lower, content: [] };
    } else {
      current.content.push(trimmed);
    }
  });
  if (current.content.length) sections.push(current);
  return sections;
}

function deriveIdentity(rawText) {
  const lines = rawText.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const name = lines[0] || '';
  const headline = lines.slice(1, 3).find((line) => !line.match(/@|https?:/i)) || '';
  return { name, headline };
}

function parseBullets(content = []) {
  return content
    .map((line) => line.replace(/^[-*\u2022\u25CF\u25E6\u2219]\s*/, '').trim())
    .filter((line) => line.length > 2);
}

function extractExperiences(sections = []) {
  const experienceSections = sections.filter((section) =>
    ['experience', 'professional experience', 'work experience', 'employment history', 'projects'].includes(section.title)
  );
  const experiences = [];
  experienceSections.forEach((section) => {
    const paragraphs = section.content.join('\n').split(/\n{2,}/);
    paragraphs.forEach((para) => {
      const lines = para.split(/\n/).map((line) => line.trim()).filter(Boolean);
      if (!lines.length) return;
      const title = lines[0];
      const timeframeMatch = para.match(/(\b\d{4}\b.*?\b(Present|\d{4})\b)/i);
      const timeframe = timeframeMatch ? normalize(timeframeMatch[0]) : '';
      const bullets = parseBullets(lines.slice(1));
      experiences.push({
        title,
        timeframe,
        bullets,
        snippet: normalize(para).slice(0, 400),
      });
    });
  });
  return experiences;
}

function extractSkills(sections = [], rawText = '') {
  const skillSection = sections.find((section) => section.title === 'skills');
  if (skillSection) {
    return skillSection.content
      .join(' ')
      .split(/[,;\n]/)
      .map((skill) => normalize(skill))
      .filter(Boolean);
  }
  const match = rawText.match(/skills:?\s*(.+)/i);
  if (!match) return [];
  return match[1]
    .split(/[,;\n]/)
    .map((skill) => normalize(skill))
    .filter(Boolean);
}

function extractSummary(sections = [], rawText = '') {
  const summarySection = sections.find((section) => ['summary', 'objective'].includes(section.title));
  if (summarySection) {
    return normalize(summarySection.content.join(' ')).slice(0, 600);
  }
  const paragraphs = rawText.split(/\n{2,}/);
  return normalize(paragraphs[0] || '').slice(0, 600);
}

export function parseResume(rawText = '') {
  const cleanText = rawText || '';
  const sections = splitSections(cleanText);
  return {
    rawText: cleanText,
    identity: deriveIdentity(cleanText),
    contact: extractContact(cleanText),
    summary: extractSummary(sections, cleanText),
    experiences: extractExperiences(sections),
    skills: extractSkills(sections, cleanText),
    updatedAt: Date.now(),
  };
}
