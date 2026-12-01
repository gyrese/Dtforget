import test from 'node:test';
import assert from 'node:assert/strict';
import { editLyrics } from '../lyrics-edit.js';
import express from 'express';
import { createCatalog } from '../catalog.js';
import { createPublisher } from '../publish.js';
import { createLibrary } from '../library.js';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs';

import { join } from 'node:path';
const words = [
  {x:'Je',t:0,e:0.3,gap:false}, {x:'chante',t:0.6,e:1,gap:false},
  {x:'avec',t:1.2,e:1.5,gap:true}, {x:'toi',t:1.8,e:2.1,gap:true},
];
test('added words keep matching timings, line breaks and hidden answer', () => {
  const result = editLyrics(words, 'Je chante encore\n[avec]\n[toi]');
  assert.deepEqual(result.map(w=>w.x), ['Je','chante','encore','avec','toi']);
  assert.equal(result[1].t, 0.6);
  assert.equal(result[2].t, 1);
  assert.equal(result[2].e, 1.2);
  assert.equal(result[3].br, true);
  assert.equal(result[4].br, true);
  assert.equal(result[3].gap, true);
  assert.deepEqual(words.map(w=>w.x), ['Je','chante','avec','toi']);
});
test('missing answer word is timed between existing answer words', () => {
  const result = editLyrics(words, 'Je chante\n[avec mon toi]');
  assert.equal(result[3].gap,true);
  assert.equal(result[3].t,1.5);
  assert.equal(result[3].e,1.8);
  assert.equal(result.at(-1).t,1.8);
});
test('corrections and deletions keep valid timing and explicit single line', () => {
  const result = editLyrics(words, 'Chante [avec toi]');
  assert.equal(result[0].br,true);
  assert.equal(result.filter(w=>w.br).length,1);
  assert.ok(result.every(w=>Number.isFinite(w.t)&&w.e>=w.t));
  assert.throws(()=>editLyrics(words,'aucune réponse'));
  assert.throws(()=>editLyrics(words,'[avec] un [toi]'));
});
test('library corrections persist and publish with the same id, answer and line breaks', async () => {
  const dir = mkdtempSync(join(import.meta.dirname,'../data/test-lyrics-'));
  const savedEnv = Object.fromEntries(['IMPORT_TOKEN','PUBLISH_URL','PUBLISH_TOKEN'].map(k=>[k,process.env[k]]));
  const servers = [];
  const serve = async app => { const server = app.listen(0,'127.0.0.1'); servers.push(server); await new Promise(r=>server.once('listening',r)); return 'http://127.0.0.1:'+server.address().port; };
  try {
    process.env.IMPORT_TOKEN='test'; delete process.env.PUBLISH_URL; delete process.env.PUBLISH_TOKEN;
    const make = name => {
      const root=join(dir,name); mkdirSync(root);
      const content=[], contentFile=join(root,'content.json');
      const library=createLibrary(content,join(root,'lists.json'));
      return {content,contentFile,library,clipsDir:root,legacyDir:root,workshopRoot:join(root,'workshop'),removeClip:()=>{}};
    };
    const online=make('online'), remote=createPublisher(online), onlineApp=express();
    onlineApp.use('/api/import',remote.importer);
    process.env.PUBLISH_URL=await serve(onlineApp); process.env.PUBLISH_TOKEN='test';
    const local=make('local');
    local.content.push({id:'song',title:'Title',film:'Artist',audio:'/media/song.mp3',words,cutAt:1.2,answer:'avec toi'});
    writeFileSync(join(local.clipsDir,'song.mp3'),'test audio');
    const app=express(); app.use(express.json());
    app.use('/api/workshop',createCatalog(local).router); app.use('/api/publish',createPublisher(local).sender);
    const url=await serve(app);
    const patch=await fetch(url+'/api/workshop/library/song',{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({lyricText:'Je chante encore\n[avec mon]\n[toi]'})});
    assert.equal(patch.status,200);
    const edited=await patch.json();
    assert.equal(edited.answer,'avec mon toi');
    assert.equal(JSON.parse(readFileSync(local.contentFile))[0].words.length,6);
    const sent=await fetch(url+'/api/publish',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({clipIds:['song']})});
    assert.equal((await sent.json()).sent,1);
    assert.equal(online.content.length,1);
    assert.equal(online.content[0].id,'song');
    assert.deepEqual(online.content[0].words,edited.words);
    assert.equal(online.content[0].answer,'avec mon toi');
  } finally {
    for (const server of servers) { server.closeAllConnections(); await new Promise(r=>server.close(r)); }
    for (const [k,v] of Object.entries(savedEnv)) { if(v===undefined) delete process.env[k]; else process.env[k]=v; }
    rmSync(dir,{recursive:true,force:true});
  }
});

