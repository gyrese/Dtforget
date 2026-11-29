// Allège les vidéos de fond déjà en ligne (720p, muettes) : à lancer une fois depuis le PC qui a ffmpeg.
//   node --env-file-if-exists=.env scripts/lighten-backgrounds.mjs [--dry-run]
// Adresse et jeton : PUBLISH_URL et PUBLISH_TOKEN (app/.env), sinon ceux de l'application DtForget Atelier.
// Chaque vidéo est relue en ligne, réencodée ici, puis renvoyée sous le même nom : les chansons n'ont rien à changer.
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { randomUUID } from 'node:crypto';
import { makeLightVideo } from '../light-video.js';

const settingsFile = join(process.env.APPDATA || '', 'DtForget Atelier', 'data', 'settings.json');
const saved = existsSync(settingsFile) ? JSON.parse(readFileSync(settingsFile, 'utf8')) : {};
const server = (process.env.PUBLISH_URL || saved.url || '').replace(/\/+$/, '');
const token = process.env.PUBLISH_TOKEN || saved.token || '';
const dryRun = process.argv.includes('--dry-run');
if (!server || !token) { console.error('Indiquez PUBLISH_URL et PUBLISH_TOKEN (app/.env), ou liez d’abord l’application DtForget Atelier.'); process.exit(1); }
const auth = { Authorization: 'Bearer ' + token };
const mb = (n) => (n / 1024 / 1024).toFixed(1) + ' Mo';

function probe(url) {
  const r = spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_type,height:format=size', '-of', 'json', url], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error('lecture impossible (ffprobe)');
  const { streams = [], format = {} } = JSON.parse(r.stdout);
  return { height: streams.find((s) => s.codec_type === 'video')?.height || 0, audio: streams.some((s) => s.codec_type === 'audio'), size: Number(format.size) || 0 };
}

const res = await fetch(server + '/api/import', { headers: auth });
if (!res.ok) { console.error('Serveur refusé (' + res.status + ') : vérifiez l’adresse et le jeton.'); process.exit(1); }
const { clips } = await res.json();
// plusieurs passages d'une même chanson partagent la même vidéo : une seule fois chacune
const videos = new Map();
for (const c of clips) if (/\.mp4$/.test(c.background?.file || '') && !videos.has(c.background.file)) videos.set(c.background.file, c);
console.log(videos.size + ' vidéo(s) de fond en ligne.');

let before = 0, after = 0, done = 0, failed = 0;
for (const [file, clip] of videos) {
  const url = server + '/media/' + encodeURIComponent(file);
  const label = clip.film + ' · ' + clip.title;
  try {
    const info = probe(url);
    if (info.height <= 720 && !info.audio) { console.log('déjà légère  ' + label + ' (' + mb(info.size) + ')'); continue; }
    if (dryRun) { console.log('à alléger    ' + label + ' (' + info.height + 'p, ' + mb(info.size) + ')'); continue; }
    const temp = join(tmpdir(), 'dtforget-' + randomUUID() + '.mp4');
    try {
      const t0 = Date.now();
      await makeLightVideo(url, temp);
      const size = statSync(temp).size;
      const put = await fetch(server + '/api/import/' + encodeURIComponent(clip.id) + '/background/' + encodeURIComponent(file), {
        method: 'PUT', headers: { ...auth, 'Content-Type': 'application/octet-stream', 'Content-Length': String(size) },
        body: readFileSync(temp), signal: AbortSignal.timeout(600000),
      });
      if (!put.ok) throw new Error('renvoi refusé (' + put.status + ')');
      before += info.size; after += size; done++;
      console.log('allégée      ' + label + ' : ' + mb(info.size) + ' → ' + mb(size) + ' en ' + Math.round((Date.now() - t0) / 1000) + ' s');
    } finally { rmSync(temp, { force: true }); }
  } catch (error) {
    failed++;
    console.log('ÉCHEC        ' + label + ' : ' + error.message);
  }
}
if (done) console.log(`\n${done} vidéo(s) allégée(s) : ${mb(before)} → ${mb(after)}.`);
if (failed) { console.log(failed + ' échec(s) : relancez le script, les vidéos déjà allégées sont sautées.'); process.exitCode = 1; }
