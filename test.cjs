'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const {project,compare,samples:s,item:e}=require('./replay.js');
const send=e('s','sent'), ok=e('o','ok'), bad=e('b','rejected');
const state=rows=>project(rows)[0].state;
test('contradiction survives all orders',()=>{
  assert.deepEqual(compare(s.collision),{orders:24,naive:{ok:12,rejected:12},checked:{conflict:24}});
});
test('true copy is harmless; distinct permutations only',()=>{
  assert.equal(project(s.duplicate)[0].copies,1);
  assert.deepEqual(compare(s.duplicate).checked,{ok:12});
});
test('site is part of both identities',()=>assert.deepEqual(project(s.sites).map(x=>x.state),['pending','ok']));
test('no terminal on physical collection or acceptance',()=>assert.equal(state(s.accepted),'pending'));
test('one operation cannot drift between targets',()=>assert.equal(state(s.binding),'conflict'));
test('same id across operations flags both even if results agree',()=>{
  const other={op:'0008'};
  const rows=[send,ok,e('s2','sent',other),e('o','ok',other)];
  assert.deepEqual(project(rows).map(x=>x.state),['conflict','conflict']);
  assert.deepEqual(project(rows),project(rows.reverse()));
});
test('contradictory results with different ids',()=>assert.equal(state([send,ok,bad]),'conflict'));
test('no sender, no success',()=>assert.equal(state([ok]),'orphan'));
test('rejection distinct from unknown',()=>assert.equal(state([bad,send]),'rejected'));
test('multiple send records require review',()=>assert.equal(state([send,e('s2','sent'),ok]),'conflict'));
test('late timeout does not erase a terminal',()=>assert.equal(state([ok,send,e('t','timeout')]),'ok'));
test('ids stay strings',()=>{
  const rows=['01','1','9007199254740992','9007199254740993'].map(op=>e(op,'sent',{op}));
  assert.equal(project(rows).length,4);
  assert.throws(()=>project([e('a','sent',{op:7})]));
});
test('composite keys do not collide at separators',()=>{
  const a=e('a','sent',{site:'A/B',op:'C'}), b=e('a','sent',{site:'A',op:'B/C'});
  assert.equal(project([a,b]).length,2);
});
test('strict invalid input rejection',()=>{
  for (const row of [null,{},[],[null],[{...send,extra:'x'}],[e('x','other')],[e(' ','sent')],[e('a','ok',{site:' A'})]])
    assert.throws(()=>project(row));
});
test('factorial work bounded',()=>{
  assert.throws(()=>compare(s.sites));
  assert.throws(()=>compare(Array(8).fill(ok)));
});
test('10,000 records; no counting repeated evidence as new action',()=>{
  assert.equal(project(Array(10000).fill(send))[0].copies,9999);
  assert.throws(()=>project(Array(10001).fill(send)));
});
