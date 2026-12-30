// Rebuild the static, synthetic-only demo: node demo.cjs
const fs=require('node:fs');
const source=fs.readFileSync('index.html','utf8');
const engine=fs.readFileSync('replay.js','utf8');
const license=fs.readFileSync('LICENSE','utf8');
const cut=source.indexOf('<main>');
if(cut<0)throw Error('missing template');
const page=source.slice(0,cut).replace('离线运行 · 不上传数据','合成数据演示 · 不读取本地文件')
  .replace('<title>回执复盘台 · Receipt Replay Lab</title>','<title>重启前后，哪条回执丢了？ · 回执复盘台</title>');
const layout=fs.readFileSync('demo-template.html','utf8');
fs.mkdirSync('docs',{recursive:true});
fs.writeFileSync('docs/index.html',page+'\n<!--\n'+license+'\n-->\n<script>\n'+engine+'\n</script>\n'+layout);
