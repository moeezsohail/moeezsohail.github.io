import assert from 'node:assert/strict';
import test from 'node:test';
import { normalize, parseCues, search } from '../../lib/search/match.ts';

const entry = (title, more = {}) => ({
  type: 'Project',
  title,
  url: `/${normalize(title).replaceAll(' ', '-')}/`,
  context: '',
  keywords: [],
  text: [],
  ...more
});
const titles = (entries, query) =>
  search(entries, query).map((result) => result.title);

test('accents, case and punctuation do not matter', () => {
  assert.deepEqual(titles([entry('Résumé')], 'RESUME'), ['Résumé']);
  assert.deepEqual(titles([entry('Next.js app')], 'next.js'), ['Next.js app']);
});

test('terms match the start of a word, never its middle', () => {
  const entries = [entry('Laws'), entry('Cloud', { keywords: ['AWS'] })];
  assert.deepEqual(titles(entries, 'aws'), ['Cloud']);
});

test('every term must appear, and titles rank first', () => {
  const entries = [
    entry('Notes', { text: ['Written on the way up the hill.'] }),
    entry('The Way Up')
  ];
  assert.deepEqual(titles(entries, 'the way up'), ['The Way Up', 'Notes']);
  assert.deepEqual(titles(entries, 'way mountain'), []);
});

test('an empty or punctuation-only query finds nothing', () => {
  assert.deepEqual(search([entry('Anything')], '  '), []);
  assert.deepEqual(search([entry('Anything')], '—'), []);
});

test('a body match comes with the matching text', () => {
  const [result] = search(
    [entry('A', { text: ['Unrelated.', 'Backups are encrypted daily.'] })],
    'encrypted'
  );
  assert.equal(result.snippet, 'Backups are encrypted daily.');
});

test('a caption match links to its moment', () => {
  const cues = parseCues(
    'WEBVTT\n\n00:00.000 --> 00:04.000\nOpening\n\n01:05.500 --> 01:09.000\n<v A>The waterfall</v>\n'
  );
  assert.deepEqual(cues, [
    { start: 0, text: 'Opening' },
    { start: 65.5, text: 'The waterfall' }
  ]);
  const film = entry('Film', { type: 'Film', url: '/films/a/', cues });
  const [result] = search([film], 'waterfall');
  assert.equal(result.url, '/films/a/?t=65');
  assert.equal(result.snippet, '1:05 · The waterfall');
  // The first moment is still named, so an open film goes back to it.
  assert.equal(search([film], 'opening')[0].url, '/films/a/?t=0');
  // A title match opens the film from the start.
  assert.equal(search([film], 'film')[0].url, '/films/a/');
});

test('a file is offered next to the result it belongs to', () => {
  const resume = entry('Résumé', {
    type: 'Résumé',
    keywords: ['Java'],
    download: { title: 'Download résumé (PDF)', url: '/r.pdf' }
  });
  assert.deepEqual(
    search([resume], 'java').map((result) => [result.url, result.download]),
    [
      ['/resume/', undefined],
      ['/r.pdf', true]
    ]
  );
});
