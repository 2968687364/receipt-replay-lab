'use strict';
// Offline experiment: split the same four records at each possible restart point.
// This tests a JSON checkpoint round-trip, not an actual process crash or fsync.
const {samples,project}=require('./replay.js');
const assert=require('node:assert/strict');
const restore=x=>JSON.parse(JSON.stringify(x));
function* orders(rows){
  if (!rows.length) {yield [];return}
  for (const [i,r] of rows.entries())
    for (const rest of orders(rows.filter((_,j)=>i!==j))) yield [r,...rest];
}
function experiment(events) {
  const counts=[];
  for (let cut=0; cut<=events.length; cut++) {
    const tally={cut,orders:0,fullConflict:0,fullOK:0,lossyConflict:0,lossyOK:0,lossyRejected:0};
    for (const rows of orders(events)) {
      const before=restore(rows.slice(0,cut)),after=rows.slice(cut);
      const full=project([...before,...after])[0];
      assert.deepEqual(full,project(events)[0]);
      // Weak checkpoint: keep all earlier decisions, but for replay dedup only
      // compare the incoming event id to the set of pre-restart ids.
      const seen=new Set(before.map(x=>JSON.stringify([x.site,x.event])));
      const weak=project([...before,...after.filter(x=>!seen.has(JSON.stringify([x.site,x.event])))])[0];
      tally.orders++;
      tally.fullConflict+=Number(full.state==='conflict');
      tally.fullOK+=Number(full.state==='ok');
      tally.lossyConflict+=Number(weak.state==='conflict');
      tally.lossyOK+=Number(weak.state==='ok');
      tally.lossyRejected+=Number(weak.state==='rejected');
    }
    counts.push(tally);
  }
  return counts;
}
const rows=experiment(samples.collision);
assert.deepEqual(rows.map(r=>r.lossyConflict),[24,12,8,12,24]);
assert.ok(rows.every(r=>r.fullConflict===24));
assert.deepEqual(rows.map(r=>r.lossyOK),[0,6,8,6,0]);
assert.deepEqual(rows.map(r=>r.lossyRejected),[0,6,8,6,0]);
console.table(rows);
console.log('Identical-copy control:');
const control=experiment(samples.duplicate);
assert.ok(control.every(r=>r.fullOK===24&&r.lossyOK===24));
console.log('120/120 indexed orders and cuts: both rules return ok.');
