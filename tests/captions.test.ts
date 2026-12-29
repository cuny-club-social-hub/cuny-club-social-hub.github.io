import {test} from 'node:test';
import assert from 'node:assert/strict';
import {toVtt} from '../src/lib/captions';

test('captions retain timings, close the final cue and escape markup',()=>{
  assert.equal(toVtt([{text:' A & B ',timestamp:[0,1.25]},{text:'<C>',timestamp:[1.2,null]}],3),
    'WEBVTT\n\n00:00:00.000 --> 00:00:01.250\nA &amp; B\n\n00:00:01.250 --> 00:00:03.000\n&lt;C&gt;\n');
});
test('no blank caption track when recognition returns no speech',()=>{
  assert.throws(()=>toVtt([],5),/No speech/);
});
