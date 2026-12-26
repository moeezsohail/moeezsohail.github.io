// Rebuilds a WebVTT file from its cues, so notes, styles and markup never ship.
const STAMP = /^(?:(\d{1,2}):)?([0-5]\d):([0-5]\d)\.(\d{3})$/;

function seconds(value) {
  const match = STAMP.exec(value);
  if (!match) return NaN;
  const [, h = 0, m, s, ms] = match;
  return Number(h) * 3600 + Number(m) * 60 + Number(s) + Number(ms) / 1000;
}

export function sanitizeCaptions(text, name = 'captions') {
  const fail = (message) => {
    throw new Error(`${name}: ${message}`);
  };
  const [header, ...blocks] = text
    .replace(/^\uFEFF/, '')
    .replace(/\r\n?/g, '\n')
    .split(/\n{2,}/);
  if (!/^WEBVTT([ \t].*)?$/.test(header.split('\n')[0])) {
    fail('captions must be a WebVTT file');
  }

  const cues = [];
  for (const block of blocks) {
    const lines = block.split('\n').filter((line) => line.trim());
    const at = lines.findIndex((line) => line.includes('-->'));
    // NOTE, STYLE and REGION blocks are dropped with everything else.
    if (at < 0 || /^(NOTE|STYLE|REGION)\b/.test(lines[0])) continue;
    const [from, rest = ''] = lines[at].split('-->').map((part) => part.trim());
    const to = rest.split(/\s+/)[0];
    if (!(seconds(to) > seconds(from))) fail(`invalid timing: ${lines[at]}`);
    const words = lines
      .slice(at + 1)
      .map((line) => line.replace(/<[^>]*>/g, '').trim())
      .filter((line) => line && !line.includes('-->'));
    if (words.length) cues.push(`${from} --> ${to}\n${words.join('\n')}`);
  }
  if (!cues.length) fail('captions have no cues');
  return `WEBVTT\n\n${cues.join('\n\n')}\n`;
}
