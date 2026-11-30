let library = { songs: [], lists: [] };
let selectedList = null;
let editingId = null;
let selectedSongs = new Set();
let pickerPage = 0;
let browsingCatalog = false;
let creatingRoom = false;
let draftCover = "";
let coverRevision = 0;
function coverSource(theme, image) { return image || "/assets/record-" + ({magic:"magic",rock:"rock",mix:"mix"}[theme] || "mix") + ".svg"; }
function art(theme, image) {
  const el = document.createElement('div');
  el.className = 'art ' + theme;
  const img = document.createElement('img');
  img.src = coverSource(theme, image);
  img.alt = ''; img.className = 'universe-illustration';
  el.append(img); return el;
}
function node(tag, cls, text) {
  const el = document.createElement(tag); el.className = cls; el.textContent = text; return el;
}
const records = new Map();
const jacketProps = new WeakMap();
const stockImages = {
  magic: 'photo-1516280440614-37939bbacd81',
  rock: 'photo-1498038432885-c6f3f1b912ee',
  mix: 'photo-1470229722913-7c0e2dbbafd3'
};
function jacketData(list) {
  return {
    image: list?.coverImage || 'https://images.unsplash.com/' + (stockImages[list?.theme] || stockImages.mix) + '?auto=format&fit=crop&w=720&q=85',
    fallback: coverSource(list?.theme)
  };
}
function mountJacket(props) {
  const el = node('div', 'jacket-mount', '');
  jacketProps.set(el, props);
  DtCards.render(el, props);
  return el;
}
const visibleSleeves = new IntersectionObserver(entries => {
  for (const { target, isIntersecting } of entries) {
    if (!isIntersecting) continue;
    visibleSleeves.unobserve(target);
    const id = target.dataset.song;
    if (!records.has(id)) {
      records.set(id, fetch('/api/song-record?' + new URLSearchParams({ id }))
        .then(response => response.ok ? response.json() : Promise.reject())
        .catch(() => { records.delete(id); return {}; }));
    }
    records.get(id).then(({ cover, artist, title }) => {
      const props = jacketProps.get(target);
      if (!props) return;
      DtCards.render(target, { ...props, image: cover || props.image, title: title || props.title, description: artist || props.description });
    });
  }
}, { rootMargin: '120px' });
function songFace(song, showMemberships = false) {
  const lists = library.lists.filter(list => list.songIds.includes(song.id));
  const face = mountJacket({
    ...jacketData(lists[0]), title: song.title, description: song.film,
    memberships: showMemberships ? lists.map(list => list.name).join(' · ') : ''
  });
  face.dataset.song = song.id;
  visibleSleeves.observe(face);
  return face;
}
function clearSongGrid(grid) {
  grid.querySelectorAll('.jacket-mount').forEach(face => {
    visibleSleeves.unobserve(face);
    jacketProps.delete(face);
    DtCards.dispose(face);
  });
  grid.replaceChildren();
}
function notify(message) { $('notice').textContent = message; $('notice').hidden = false; }
async function loadLibrary() {
  try {
    const res = await fetch('/api/library');
    if (!res.ok) throw new Error('La bibliothèque est indisponible. Rechargez la page pour réessayer.');
    library = await res.json(); renderStyles();
  } catch (error) { notify(error.message); }
}
function renderStyles() {
  clearSongGrid($('styles'));
  $('library-count').textContent = library.lists.length + ' UNIVERS · ' + library.songs.length + ' CHANSONS';
  library.lists.forEach((list) => {
    const card = node('button', 'style-card', ''); card.type = 'button';
    card.setAttribute('aria-label', list.name + ', ' + list.songIds.length + ' chansons');
    card.append(mountJacket({ ...jacketData(list), title: list.name, description: list.songIds.length + ' chansons' }));
    card.dataset.listId = list.id;
    card.onclick = () => selectUniverse(list.id);
    $('styles').append(card);
  });
  selectUniverse(selectedList?.id || library.lists[0]?.id);
  document.dispatchEvent(new CustomEvent('host:library-rendered'));
}
function openDetail(id) {
  selectedList = library.lists.find(l => l.id === id);
  if (!selectedList) return;
  $('notice').hidden = true;
  $('detail-cover').replaceChildren(art(selectedList.theme, selectedList.coverImage));
  $('detail-name').textContent = selectedList.name;
  $('detail-description').textContent = selectedList.description;
  const count = selectedList.songIds.length;
  document.querySelectorAll('[name=rounds], #rounds-custom').forEach(input => { input.disabled = !count; });
  $('rounds-custom').max = Math.max(1, count);
  updateRounds();
  $('create-room').disabled = !count || !socket.connected;
  $('detail-hint').textContent = count ? '' : 'Ajoutez des chansons pour jouer.';
  clearSongGrid($('detail-songs'));
  library.songs.filter(s => selectedList.songIds.includes(s.id)).forEach(s => {
    const tile = node('div', 'song-tile', ''); tile.append(songFace(s)); $('detail-songs').append(tile);
  });
  show('s-detail');
}
function openEditor(id) {
  editingId = id;
  coverRevision++;
  $("save-list").disabled = false;
  const list = library.lists.find(l => l.id === id);
  selectedSongs = new Set(list?.songIds || []);
  $('list-name').value = list?.name || '';
  $('list-description').value = list?.description || '';
  $('list-theme').value = list?.theme || 'mix';
  draftCover = list?.coverImage || ''; $('list-cover').value = ''; $('cover-status').textContent = ''; updateCoverPreview();
  $('song-search').value = ''; browsingCatalog = false; $('save-status').textContent = '';
  $('list-nav').replaceChildren();
  library.lists.forEach(l => {
    const b = node('button', 'quiet', '');
    const thumb = new Image();
    thumb.src = coverSource(l.theme, l.coverImage);
    thumb.alt = '';
    b.append(thumb, node('span', 'playlist-name', l.name), node('span', 'playlist-count', String(l.songIds.length)));
    b.setAttribute('aria-label', l.name + ', ' + l.songIds.length + ' chansons');
    b.setAttribute('aria-current', String(l.id === id));
    b.onclick = () => openEditor(l.id);
    $('list-nav').append(b);
  });
  resetPickerPage(); show('s-library');
}
function matchingSongs() {
  const query = $('song-search').value;
  return library.songs.filter((song) =>
    (browsingCatalog || selectedSongs.has(song.id)) && libraryMatches(query, song.title, song.film));
}
function renderPicker() {
  const songs = matchingSongs().sort((a, b) => libraryCollator.compare(a.title, b.title) || libraryCollator.compare(a.film, b.film));
  $('songs-heading').textContent = browsingCatalog ? 'Bibliothèque de chansons' : 'Chansons de la liste';
  $('browse-songs').textContent = browsingCatalog ? 'Revenir à la liste' : 'Ajouter des chansons';
  $('select-visible').hidden = !browsingCatalog;
  const page = libraryPage('song', songs, pickerPage, browsingCatalog ? 12 : Math.max(1, songs.length));
  pickerPage = page.current;
  const picker = $('song-picker');
  clearSongGrid(picker);
  picker.scrollTop = 0;
  $('song-results').textContent = songs.length ? songs.length + (songs.length === 1 ? ' chanson' : ' chansons') : '';
  $('select-visible').disabled = !songs.some((song) => !selectedSongs.has(song.id));
  page.items.forEach(song => {
    const label = node('div', 'song-option', '');
    label.dataset.selected = String(selectedSongs.has(song.id));
    if (browsingCatalog) {
      const input = document.createElement('input');
      input.type = 'checkbox';
      input.checked = selectedSongs.has(song.id);
      input.setAttribute('aria-label', 'Inclure ' + song.title + ' dans la liste');
      input.onchange = () => {
        input.checked ? selectedSongs.add(song.id) : selectedSongs.delete(song.id);
        label.dataset.selected = String(input.checked);
        updateCount();
        $('select-visible').disabled = !songs.some(song => !selectedSongs.has(song.id));
      };
      label.append(input);
    } else {
      const remove = node('button', 'quiet remove-song', 'Retirer');
      remove.type = 'button';
      remove.setAttribute('aria-label', 'Retirer ' + song.title + ' de la liste');
      remove.onclick = () => { selectedSongs.delete(song.id); renderPicker(); };
      label.append(remove);
    }
    label.append(songFace(song, true));
    const test = node('button', 'quiet test-song', '▶ Tester'); test.type = 'button';
    test.setAttribute('aria-label', 'Tester « ' + song.title + ' » seul, sans salon');
    test.onclick = (event) => { event.preventDefault(); startSoloTest(song); };
    label.append(test); $('song-picker').append(label);
  });
  if (!songs.length) $('song-picker').append(node('p', 'empty', !browsingCatalog && !selectedSongs.size ? 'Cette liste est vide. Cliquez sur « Ajouter des chansons » pour la remplir.' : 'Aucune chanson trouvée.'));
  updateCount();
}
function updateCount() { $('selected-count').textContent = selectedSongs.size + ' sélectionnée' + (selectedSongs.size > 1 ? 's' : ''); }
function resetPickerPage() { pickerPage = 0; renderPicker(); }
$('song-search').oninput = resetPickerPage;
$('song-prev').onclick = () => { pickerPage--; renderPicker(); };
$('song-next').onclick = () => { pickerPage++; renderPicker(); };
$('manage').onclick = () => openEditor(library.lists[0]?.id || null);
$('new-list').onclick = () => { openEditor(null); $('list-name').focus(); };
$('edit-list').onclick = () => openEditor(selectedList.id);
document.querySelectorAll('.back-menu').forEach(b => b.onclick = () => { $('notice').hidden = true; show('s-menu'); });
$('list-form').onsubmit = async (event) => {
  event.preventDefault(); $('save-list').disabled = true; $('save-status').textContent = 'Enregistrement…';
  try {
    const response = await fetch(editingId ? '/api/lists/' + encodeURIComponent(editingId) : '/api/lists', {
      method: editingId ? 'PUT' : 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: $('list-name').value, description: $('list-description').value, theme: $('list-theme').value, coverImage: draftCover, songIds: [...selectedSongs] }),
    });
    const result = await response.json(); if (!response.ok) throw new Error(result.error || 'Enregistrement impossible.');
    if ((result.coverImage || '') !== draftCover) throw new Error('Le serveur utilise une ancienne version et n’a pas enregistré cette image. Votre aperçu est conservé. Redémarrez le serveur puis réessayez.');
    const index = library.lists.findIndex(l => l.id === result.id);
    if (index < 0) library.lists.push(result); else library.lists[index] = result;
    renderStyles(); openEditor(result.id); $('save-status').textContent = 'Liste enregistrée.';
  } catch (error) { $('save-status').textContent = error.message; }
  finally { $('save-list').disabled = false; }
};
const HOST_SESSION_KEY = 'dtf-host-session';
let hostSession = null;
try { hostSession = JSON.parse(sessionStorage.getItem(HOST_SESSION_KEY) || 'null'); } catch {}
let hostRequest = null;
let hostRetry;

function saveHostSession(value) {
  hostSession = value;
  try {
    if (value) sessionStorage.setItem(HOST_SESSION_KEY, JSON.stringify(value));
    else sessionStorage.removeItem(HOST_SESSION_KEY);
  } catch {}
}

function connectionState(message = '') {
  $('connection').textContent = socket.connected && !message ? 'Connecté' : 'Connexion au serveur…';
  $('stage-connection').textContent = message;
  $('stage-connection').hidden = !message;
  creatingRoom = Boolean(hostSession?.pending);
  $('create-room').textContent = creatingRoom ? 'Création du salon…' : 'Créer le salon →';
  $('create-room').disabled = !socket.connected || Boolean(hostSession) || !selectedList?.songIds.length;
  $('leave-room').disabled = !socket.connected || Boolean(message);
  $('again').disabled = !socket.connected || Boolean(message);
  if (message) {
    $('start').disabled = true;
    $('next').disabled = true;
  }
}

function renderRoom(data) {
  if (data.list) roomCover = coverSource(data.list.theme, data.list.coverImage);
  $('code').textContent = data.code;
  $('live-code').textContent = data.code;
  for (const id of ['qr', 'live-qr']) {
    $(id).hidden = !data.qr;
    if (data.qr) $(id).src = data.qr;
  }
  $('join-url').textContent = data.joinUrl;
  $('live-link').href = data.joinUrl;
  $('lobby-style').textContent = (data.list?.name || 'Salon') + ' · ' + data.rounds + ' manches';
  renderPlayers(data.players);
  if (data.state === 'lobby') return show('s-lobby');
  renderIntro(data.intro);
  if (data.clip) renderClip(data.clip);
  if (data.answerWindow) {
    renderAnswerWindow(data.answerWindow);
    renderAnswerCount(data.answers);
  }
  if (data.reveal) renderReveal(data.reveal);
  if (data.final) renderFinal(data.final);
}

function clearHostRoom(message = '') {
  saveHostSession(null);
  hostRequest = null;
  clearTimeout(hostRetry);
  $('live-join').open = false;
  connectionState();
  show('s-menu');
  if (message) notify(message);
}

function syncHost(event = 'host:resume') {
  clearTimeout(hostRetry);
  if (!socket.connected || !hostSession || hostRequest) return;
  const attempt = hostRequest = hostSession;
  connectionState(attempt.leaving ? 'Fermeture du salon…' : attempt.pending ? 'Création du salon…' : 'Reprise du salon…');
  const onResponse = (error, data) => {
    if (hostRequest !== attempt) return;
    hostRequest = null;
    if (!socket.connected) return;
    if (error || data?.retry) {
      hostRetry = setTimeout(syncHost, 1000);
      return;
    }
    if (event === 'host:leave' && data?.ok) return clearHostRoom();
    if (!data?.ok) {
      if (event === 'host:resume' && attempt.pending) return syncHost('host:create');
      if (event === 'host:resume' && attempt.leaving) return clearHostRoom();
      clearHostRoom(data?.error || 'Le salon a expiré. Créez un nouveau salon.');
      return;
    }
    saveHostSession({ token: attempt.token, leaving: attempt.leaving });
    if (attempt.leaving) return syncHost('host:leave');
    connectionState();
    renderRoom(data);
  };
  const request = socket.timeout(GAME_ACK_MS);
  if (event === 'host:leave') request.emit(event, onResponse);
  else request.emit(event, { ...attempt.pending, token: attempt.token }, onResponse);
}

$('create-room').onclick = () => {
  if (!socket.connected || creatingRoom || hostSession) return;
  $('notice').hidden = true;
  saveHostSession({ token: gameToken(), pending: {
    listId: selectedList.id, rounds: roundsWanted(), origin: location.origin,
    answerSeconds: Number(document.querySelector('[name=answer-time]:checked').value),
  } });
  syncHost('host:create');
};
$('leave-room').onclick = $('again').onclick = () => {
  if (!socket.connected || !hostSession || hostRequest) return;
  saveHostSession({ token: hostSession.token, leaving: true });
  syncHost('host:leave');
};
// Bouton ✕ pendant la partie : après confirmation, le serveur arrête la partie et renvoie tout le monde
// dans la salle d'attente du salon (même code, mêmes joueurs). La télécommande peut faire de même.
function openQuitDialog() {
  if ($('quit-game').hidden || $('quit-dialog').open) return;
  $('quit-error').hidden = true;
  $('quit-confirm').disabled = false;
  $('quit-dialog').showModal();
}
$('quit-game').onclick = openQuitDialog;
// le ✕ reste invisible sur la TV : il apparaît quand la souris bouge, puis s'efface après un moment d'inactivité
let pointerIdle;
function hideQuitWhenIdle() {
  if ($('quit-game').matches(':hover')) pointerIdle = setTimeout(hideQuitWhenIdle, 2500); // pas sous le curseur
  else document.body.classList.remove('pointer-active');
}
document.addEventListener('pointermove', () => {
  document.body.classList.add('pointer-active');
  clearTimeout(pointerIdle);
  pointerIdle = setTimeout(hideQuitWhenIdle, 2500);
});
$('quit-confirm').onclick = (event) => {
  event.preventDefault();
  const fail = (message) => { $('quit-confirm').disabled = false; $('quit-error').textContent = message; $('quit-error').hidden = false; };
  if (!socket.connected || !hostSession || hostRequest) return fail('Le jeu est hors ligne. Réessayez dans un instant.');
  $('quit-confirm').disabled = true;
  socket.timeout(GAME_ACK_MS).emit('host:quit', (error, res) => {
    if (error || !res?.ok) return fail('La partie n’a pas pu être arrêtée. Réessayez.');
    $('quit-dialog').close('quit');
  });
};
document.addEventListener('keydown', (event) => { if (event.key === 'Escape' && !soloTest) openQuitDialog(); });
socket.on('game:quit', (data) => {
  if ($('quit-dialog').open) $('quit-dialog').close('quit');
  clearInterval(answerTimer);
  renderRoom(data);
});
socket.on('connect', () => { connectionState(); syncHost(); });
socket.on('disconnect', () => {
  hostRequest = null;
  clearTimeout(hostRetry);
  audio.pause();
  connectionState('Connexion interrompue. Reconnexion automatique…');
});
socket.on('connect_error', () => connectionState('Serveur inaccessible pour le moment. Nouvel essai automatique…'));
socket.on('host:replaced', () => clearHostRoom('Le salon est ouvert sur un autre écran hôte.'));
reconnectWhenOnline(socket);
connectionState('Connexion au serveur…');
socket.connect();
loadLibrary();
// Navigation de la collection au clavier, comme un menu de console.
$('styles').addEventListener('keydown', event => {
  const cards = [...$('styles').querySelectorAll('.style-card')];
  const index = cards.indexOf(document.activeElement);
  if (index < 0) return;
  let next;
  if (event.key === 'ArrowRight') next = (index + 1) % cards.length;
  if (event.key === 'ArrowLeft') next = (index - 1 + cards.length) % cards.length;
  if (event.key === 'Home') next = 0;
  if (event.key === 'End') next = cards.length - 1;
  if (next !== undefined) { event.preventDefault(); cards[next].focus(); }
});

function selectUniverse(id) {
  selectedList = library.lists.find(l => l.id === id) || library.lists[0];
  if (!selectedList) return;
  document.querySelector('.hero').dataset.theme = selectedList.theme;
  document.querySelector('.hero-art').src = coverSource(selectedList.theme, selectedList.coverImage);
  $('selected-title').textContent = selectedList.name;
  $('selected-meta').textContent = selectedList.songIds.length + ' chansons';
  document.querySelector('.hero-index').textContent = String(library.lists.indexOf(selectedList)+1).padStart(2,'0') + ' / ' + String(library.lists.length).padStart(2,'0');
  document.querySelectorAll('.style-card').forEach(c => { const selected = c.dataset.listId === selectedList.id; c.classList.toggle('is-selected',selected); c.setAttribute('aria-pressed',String(selected)); });
  $('explore-universe').disabled = false; $('edit-featured').disabled = false;
  document.dispatchEvent(new CustomEvent('host:universe-selected'));
}
$('explore-universe').onclick = () => openDetail(selectedList.id);
$('edit-featured').onclick = () => openEditor(selectedList.id);
$('browse-songs').onclick = () => {
  browsingCatalog = !browsingCatalog;
  $('song-search').value = '';
  resetPickerPage();
};
$('select-visible').onclick = () => { matchingSongs().forEach((song) => selectedSongs.add(song.id)); renderPicker(); };
$('clear-selection').onclick = () => { selectedSongs.clear(); renderPicker(); };
$('fullscreen').onclick = async () => { try { if (document.fullscreenElement) await document.exitFullscreen(); else await document.documentElement.requestFullscreen(); } catch { notify('Le plein écran est indisponible dans ce navigateur.'); } };
document.addEventListener('fullscreenchange', () => $('fullscreen').setAttribute('aria-label',document.fullscreenElement ? 'Quitter le plein écran' : 'Passer en plein écran'));

// 3, 5, 10 manches, ou le nombre qu'on veut (au plus une manche par chanson de la liste)
function roundsWanted() {
 const choice = document.querySelector('[name=rounds]:checked').value;
 return choice === 'custom' ? Math.max(1, Math.round(Number($('rounds-custom').value)) || 1) : Number(choice);
}
function updateRounds() {
 const count = selectedList?.songIds.length || 0;
 $('detail-count').textContent = count + ' chansons · ' + Math.min(roundsWanted(),count) + ' manches';
}
document.querySelectorAll('[name=rounds]').forEach(input => input.addEventListener('change',updateRounds));
// taper un nombre choisit cette option
$('rounds-custom').addEventListener('input', () => { document.querySelector('[name=rounds][value=custom]').checked = true; updateRounds(); });
$('rounds-custom').addEventListener('focus', () => { document.querySelector('[name=rounds][value=custom]').checked = true; updateRounds(); });

function updateCoverPreview() { $('cover-preview').src = coverSource($('list-theme').value,draftCover); $('remove-cover').disabled = !draftCover; }
$('list-theme').addEventListener('change',updateCoverPreview);
$('remove-cover').onclick = () => { coverRevision++; draftCover = ''; $('save-list').disabled = false; $('list-cover').value = ''; $('cover-status').textContent = 'Illustration rétablie. Enregistrez pour appliquer.'; updateCoverPreview(); };
$('list-cover').onchange = async () => {
 const revision = ++coverRevision; const file = $('list-cover').files[0];
 if (!file) { $('save-list').disabled = false; return; }
 if (!['image/jpeg','image/png','image/webp'].includes(file.type) || file.size > 15*1024*1024) { $('save-list').disabled = false; $('cover-status').textContent = 'Choisissez un JPG, PNG ou WebP de moins de 15 Mo.'; return; }
 $('save-list').disabled = true; $('cover-status').textContent = 'Préparation de l’image…';
 let bitmap;
 try {
  bitmap = await createImageBitmap(file); if (revision !== coverRevision) return;
  const ratio = Math.min(1,1280/Math.max(bitmap.width,bitmap.height));
  const canvas = document.createElement('canvas'); canvas.width = Math.max(1,Math.round(bitmap.width*ratio)); canvas.height = Math.max(1,Math.round(bitmap.height*ratio));
  const ctx = canvas.getContext('2d'); ctx.fillStyle = '#121116'; ctx.fillRect(0,0,canvas.width,canvas.height); ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
  let data = canvas.toDataURL('image/jpeg',.82); if(data.length>700000)data=canvas.toDataURL('image/jpeg',.6);
  if(data.length>700000)throw Error('Image trop détaillée. Choisissez une image plus petite.');
  draftCover=data; updateCoverPreview(); $('cover-status').textContent = 'Image prête à enregistrer.';
 } catch(error) { if(revision===coverRevision)$('cover-status').textContent = 'Impossible de préparer cette image. Essayez une autre image.'; }
 finally { bitmap?.close(); if(revision===coverRevision)$('save-list').disabled=false; }
};


// Test d'une chanson seule depuis la bibliothèque : l'écran la joue comme en partie
// (présentation, paroles, coupure, chrono, révélation), sans salon ni joueur.
const SOLO_ANSWER_S = 5;
let soloTest = null;
async function startSoloTest(song) {
  if (soloTest) return;
  if (hostSession) return notify('Fermez le salon en cours avant de tester une chanson.');
  $('notice').hidden = true;
  // le clic autorise la lecture audio sur cette page
  unlockStageAudio()?.catch(() => {});
  audio.play().catch(() => {});
  audio.pause();
  let data;
  try {
    const res = await fetch('/api/test-song?' + new URLSearchParams({ id: song.id }));
    data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Impossible de tester cette chanson.');
  } catch (error) { return notify(error.message || 'Impossible de tester cette chanson.'); }
  roomCover = coverSource($('list-theme').value, draftCover);
  soloTest = { data, index: 0, timers: [], next: () => playSoloPassage(soloTest.index + 1) };
  $('solo-test').hidden = false;
  document.querySelector('.hint-next').hidden = true; // pas de télécommande sans salon
  playSoloPassage(0);
}
function playSoloPassage(index) {
  const test = soloTest;
  if (!test) return;
  test.timers.forEach(clearTimeout);
  test.timers = [];
  clearInterval(answerTimer);
  const passages = test.data.passages;
  if (index >= passages.length) return stopSoloTest();
  test.index = index;
  const { film, title, answer, clip: c } = passages[index];
  const last = index + 1 >= passages.length;
  const later = (seconds, run) => test.timers.push(setTimeout(() => { if (soloTest === test) run(); }, seconds * 1000));
  renderIntro({ round: index + 1, total: passages.length, film, title });
  // mêmes délais que le serveur pendant une partie : présentation, puis chrono ouvert à la coupure
  later(test.data.introMs / 1000, () => {
    renderClip({ ...c, elapsed: 0 });
    $('bar-msg').textContent = 'Test seul · aucun joueur';
    $('answers').textContent = '';
    const music = Math.max(0, c.bedEnd - c.cutAt);
    later(c.cutAt, () => {
      renderAnswerWindow({ seconds: music + SOLO_ANSWER_S, music, timer: SOLO_ANSWER_S });
      $('answers').textContent = '';
      later(music + SOLO_ANSWER_S, () => {
        renderReveal({ answer, film, title, ranking: [], last, revealAt: c.revealAt });
        $('rev-ranking').replaceChildren(node('div', 'msg', 'Test seul : aucun joueur.'));
        $('next').textContent = last ? 'Fin du test →' : 'Passage suivant →';
      });
    });
  });
}
function stopSoloTest() {
  if (!soloTest) return;
  soloTest.timers.forEach(clearTimeout);
  clearInterval(answerTimer);
  soloTest = null;
  roomCover = null;
  $('solo-test').hidden = true;
  document.querySelector('.hint-next').hidden = false;
  show('s-library'); // la liste en cours de modification reste telle quelle
}
$('replay-test').onclick = () => { if (soloTest) playSoloPassage(soloTest.index); };
$('stop-test').onclick = stopSoloTest;
document.addEventListener('keydown', (event) => { if (soloTest && event.key === 'Escape') stopSoloTest(); });
