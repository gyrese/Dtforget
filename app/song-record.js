import { searchText, searchVariants } from './search-text.js';

const compact = value => searchText(value).replace(/ /g, '');
function matchesName(input, actual) {
  const expected = compact(input), found = compact(actual);
  if (!expected) return false;
  if (!String(input).includes('\uFFFD')) return found === expected || found.startsWith(expected + 'remaster') || found.startsWith(expected + 'live');
  const parts = String(input).split('\uFFFD').map(compact);
  if (parts.join('').length < 5) return false;
  return new RegExp('^' + parts.join('[a-z0-9]{1,3}') + '(?:remaster.*|live.*)?$').test(found);
}

export function matchSongRecord(song, hit) {
  const credits = compact([hit.artistName, hit.collectionName].join(' '));
  const credit = compact(song.film);
  const normal = matchesName(song.title, hit.trackName) &&
    (credits.includes(credit) || matchesName(song.film, hit.artistName));
  const swapped = matchesName(song.film, hit.trackName) && matchesName(song.title, hit.artistName);
  return Boolean(credit && (normal || swapped));
}

export async function findSongRecord(song, request = fetch) {
  // L'artiste seul permet de retrouver un titre dont une lettre a déjà été perdue.
  const queries = [...new Set([
    ...searchVariants(song.title + ' ' + song.film),
    ...searchVariants(song.film),
    ...searchVariants(song.title),
  ])];
  let successful = false, failure;
  for (const term of queries) {
    try {
      const query = new URLSearchParams({ term, country: 'FR', entity: 'song', limit: '100' });
      const response = await request('https://itunes.apple.com/search?' + query, { signal: AbortSignal.timeout(6000) });
      if (!response.ok) throw new Error('Catalogue indisponible');
      const { results } = await response.json();
      successful = true;
      const hit = results.find(hit => matchSongRecord(song, hit));
      if (hit) return {
        title: hit.trackName, artist: hit.artistName, album: hit.collectionName,
        cover: hit.artworkUrl100?.replace(/100x100bb/, '600x600bb'),
      };
    } catch (error) { failure = error; }
  }
  if (!successful) throw failure;
  return {};
}
