const STYLE_TONES = {
  simple: 'Use clear, direct sentences with minimal jargon.',
  confident: 'Write with a confident, assured tone while staying professional.',
  friendly: 'Use a warm, personable tone that still sounds professional.',
  creative: 'Be imaginative and engaging while remaining relevant to the prompt.',
  formal: 'Use a polished, formal tone suited for executive communication.',
};

function limitInstruction(limit) {
  if (!limit?.value) return '';
  if (limit.type === 'words') return `Stay within ${limit.value} words.`;
  return `Stay within ${limit.value} characters.`;
}

function buildContext(resume) {
  if (!resume) return '';
  const lines = [];
  if (resume.identity?.name) {
    lines.push(`Name: ${resume.identity.name}`);
  }
  if (resume.identity?.headline) {
    lines.push(`Headline: ${resume.identity.headline}`);
  }
  if (resume.summary) {
    lines.push(`Summary: ${resume.summary}`);
  }
  if (resume.skills?.length) {
    lines.push(`Skills: ${resume.skills.slice(0, 30).join(', ')}`);
  }
  if (resume.experiences?.length) {
    const expLines = resume.experiences.slice(0, 4).map((exp) => {
      const bulletPreview = exp.bullets?.slice(0, 3).join(' | ');
      return `- ${exp.title}${exp.timeframe ? ` (${exp.timeframe})` : ''}${bulletPreview ? ` :: ${bulletPreview}` : ''}`;
    });
    lines.push('Experience Highlights:\n' + expLines.join('\n'));
  }
  return lines.join('\n');
}

function buildPrompt({ field, resume, style = 'simple', mode = 'fill' }) {
  const tone = STYLE_TONES[style] || STYLE_TONES.simple;
  const question = field?.label || 'the application question';
  const limit = limitInstruction(field?.limit);
  const existingAnswer = field?.value || '';
  const context = buildContext(resume);
  const requestType = mode === 'rewrite' ? 'Revise the existing answer using the instructions.' : 'Generate a new answer using the instructions.';

  const promptParts = [
    'You are assisting a job applicant by drafting responses for an application form.',
    tone,
    limit,
    'Ensure the response sounds like it was written by the applicant, stays honest, and is specific.',
    requestType,
    `Question: ${question}`,
  ];

  if (existingAnswer && mode === 'rewrite') {
    promptParts.push(`Existing answer: ${existingAnswer}`);
  }
  if (context) {
    promptParts.push('Candidate context:\n' + context);
  }

  return promptParts.filter(Boolean).join('\n\n');
}

function clipToLimit(text, limit) {
  if (!limit?.value || !text) return text;
  if (limit.type === 'characters') {
    return text.slice(0, limit.value);
  }
  if (limit.type === 'words') {
    const words = text.trim().split(/\s+/);
    if (words.length <= limit.value) return text;
    return words.slice(0, limit.value).join(' ');
  }
  return text;
}

async function callLLM(apiConfig, { prompt, temperature = 0.7 }) {
  if (!apiConfig?.endpoint) {
    throw new Error('Missing API endpoint');
  }
  if (!apiConfig?.key) {
    throw new Error('Missing API key');
  }
  const url = apiConfig.endpoint;
  const model = apiConfig.model || 'gpt-3.5-turbo';
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiConfig.key}`,
      ...(apiConfig.headers || {}),
    },
    body: JSON.stringify({
      model,
      messages: [
        { role: 'system', content: 'You help craft concise, personalised job application answers.' },
        { role: 'user', content: prompt },
      ],
      temperature,
    }),
  });
  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`LLM request failed: ${response.status} ${errorText}`);
  }
  const data = await response.json();
  const message = data?.choices?.[0]?.message?.content;
  if (!message) throw new Error('Empty LLM response');
  return message.trim();
}

export async function generateFieldResponse({ field, resume, style = 'simple', mode = 'fill', apiConfig }) {
  const prompt = buildPrompt({ field, resume, style, mode });
  const raw = await callLLM(apiConfig, { prompt });
  const clipped = clipToLimit(raw, field?.limit);
  return clipped;
}

export { clipToLimit };
