'use strict';
// Stateless projection for a *complete, untrusted, synthetic* event batch.
const Replay = (() => {
  const fields = ['site', 'op', 'kind', 'target', 'event', 'result'];
  const statuses = ['sent', 'timeout', 'accepted', 'collected', 'ok', 'rejected'];
  const key = (...parts) => JSON.stringify(parts);
  const cmp = (a,b) => a < b ? -1 : a > b ? 1 : 0;
  function validate(rows) {
    if (!Array.isArray(rows) || rows.length < 1 || rows.length > 10000)
      throw Error('请输入 1 至 10,000 条事件组成的 JSON 数组。');
    rows.forEach((r,i) => {
      if (!r || typeof r !== 'object' || Array.isArray(r) ||
          Object.keys(r).length !== fields.length ||
          fields.some(f => !Object.hasOwn(r,f) || typeof r[f] !== 'string' ||
            !r[f].trim() || r[f] !== r[f].trim() || r[f].length > 128 || /[\x00-\x1f\x7f]/.test(r[f])))
        throw Error('第 '+(i+1)+' 条：仅允许 '+fields.join(', ')+' 六个非空字符串字段（最长 128，无首尾空格或控制符）。');
      if (!statuses.includes(r.result)) throw Error('第 '+(i+1)+' 条：未知 result。');
    });
  }
  function project(rows) {
    validate(rows);
    const operations = new Map(), versions = new Map(), seen = new Set();
    for (const r of rows) {
      const op = key(r.site,r.op), id = key(r.site,r.event);
      if (!operations.has(op)) operations.set(op, {
        site:r.site, op:r.op, bindings:new Set(), ids:new Set(), results:new Set(), sends:new Set(), copies:0
      });
      const o = operations.get(op);
      const version = key(...fields.map(f => r[f]));
      if (seen.has(version)) { o.copies++; continue; }
      seen.add(version);
      versions.set(id,(versions.get(id) || 0)+1);
      o.ids.add(id);
      o.bindings.add(key(r.kind,r.target));
      o.results.add(r.result);
      if (r.result === 'sent') o.sends.add(id);
    }
    const report = [];
    for (const o of operations.values()) {
      const reasons = [], has = s => o.results.has(s);
      const conflicts = [...o.ids].filter(id => versions.get(id)>1).map(id => JSON.parse(id)[1]).sort();
      if (conflicts.length) reasons.push('同一事件号出现不同内容');
      if (o.bindings.size>1) reasons.push('同一操作对应多个动作或对象');
      if (o.sends.size>1) reasons.push('发现多个不同的发送记录');
      if (has('ok') && has('rejected')) reasons.push('终态互相矛盾');
      const state = reasons.length ? 'conflict' : !o.sends.size ? 'orphan' :
        has('ok') ? 'ok' : has('rejected') ? 'rejected' : 'pending';
      if (state==='orphan') reasons.push('缺少发送记录，不能关联结果');
      if (state==='pending') reasons.push('尚无明确终态，需核对原操作');
      report.push({site:o.site,op:o.op,state,bindings:[...o.bindings].sort().map(x=>JSON.parse(x)),
        evidence:[...o.results].sort(), copies:o.copies, conflicts, reasons});
    }
    return report.sort((a,b)=>cmp(a.site,b.site)||cmp(a.op,b.op));
  }
  // An intentionally weak comparison: first payload per ID, last terminal result wins.
  function naive(rows) {
    const seen = new Set();
    let state='pending';
    for (const r of rows) {
      if (seen.has(r.event)) continue;
      seen.add(r.event);
      if (r.result==='ok'||r.result==='rejected') state=r.result;
    }
    return state;
  }
  function compare(rows) {
    validate(rows);
    if (rows.length>7 || rows.some(r=>r.site!==rows[0].site || r.op!==rows[0].op))
      throw Error('全排列对照仅支持同一站点、同一操作的 1 至 7 条事件。');
    const tally = {orders:0, naive:{}, checked:{}};
    function visit(prefix,rest) {
      if (!rest.length) {
        tally.orders++;
        const a=naive(prefix), b=project(prefix)[0].state;
        tally.naive[a]=(tally.naive[a]||0)+1;
        tally.checked[b]=(tally.checked[b]||0)+1;
        return;
      }
      const used=new Set();
      rest.forEach((r,i)=>{
        const v=key(...fields.map(f=>r[f]));
        if (used.has(v)) return;
        used.add(v);
        visit([...prefix,r],rest.filter((_,j)=>i!==j));
      });
    }
    visit([],rows);
    return tally;
  }
  function item(event,result,overrides={}) {
    return {site:'A',op:'0007',kind:'renew',target:'card-02',event,result,...overrides};
  }
  const sent=item('S1','sent'), timeout=item('T1','timeout'), ok=item('R1','ok');
  const samples = {
    collision:[sent,timeout,ok,item('R1','rejected')],
    duplicate:[sent,timeout,ok,{...ok}],
    accepted:[sent,item('A1','accepted'),timeout,item('C1','collected')],
    sites:[sent,timeout,item('S1','sent',{site:'B'}),item('R1','ok',{site:'B'})],
    binding:[sent,item('R1','ok',{target:'card-03'})]
  };
  return {project,compare,samples,item};
})();
if (typeof module !== 'undefined') module.exports=Replay;
