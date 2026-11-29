// Vidéo de fond allégée : le jeu la montre muette, assombrie, derrière les paroles.
// 720p au plus, sans piste son, une image clé toutes les 2 s (recalage rapide sur la musique) et
// l'index en tête du fichier pour démarrer sans tout télécharger : environ 4 fois plus léger qu'un clip 1080p.
import { spawn } from 'node:child_process';

export const LIGHT_VIDEO_ARGS = ['-an', '-vf', "scale=-2:'min(720,ih)'", '-c:v', 'libx264', '-preset', 'medium', '-crf', '30',
  '-g', '60', '-pix_fmt', 'yuv420p', '-movflags', '+faststart'];

// input : fichier local ou adresse http(s) ; output : fichier .mp4 écrit en entier ou pas du tout
export function makeLightVideo(input, output) {
  return new Promise((resolve, reject) => {
    const child = spawn('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-i', input, ...LIGHT_VIDEO_ARGS, output], { windowsHide: true });
    let err = '';
    child.stderr.on('data', (c) => { err = (err + c).slice(-2000); });
    child.on('error', () => reject(new Error('ffmpeg est introuvable sur ce PC.')));
    child.on('close', (code) => code === 0 ? resolve(output) : reject(new Error('Allègement de la vidéo impossible (ffmpeg) : ' + err.trim().split('\n').pop())));
  });
}
