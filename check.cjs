'use strict';
const fs=require('node:fs');
const {project,compare,samples}=require('./replay.js');
try {
  const args=process.argv.slice(2);
  if (args.length>1) throw Error('Usage: node check.cjs [events.json]');
  const rows=args.length ? JSON.parse(fs.readFileSync(args[0],'utf8').replace(/^\uFEFF/,'')) : samples.collision;
  const report=project(rows);
  const out={report};
  if (rows.length<=7 && report.length===1) out.comparison=compare(rows);
  console.log(JSON.stringify(out,null,2));
  if (report.some(r=>r.state!=='ok')) process.exitCode=1;
} catch (e) { console.error(e.message); process.exitCode=2; }
