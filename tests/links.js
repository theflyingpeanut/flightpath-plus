// Run: node tests/links.js
const a=require('assert'),{linkFor:l,browserName:b}=require('../src/links.js');
a.equal(l.kofi('some name'),'https://ko-fi.com/some%20name');
a.equal(l.buymeacoffee('x'),'https://buymeacoffee.com/x');
const ff='Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:140.0) Gecko/20100101 Firefox/140.0';
a.equal(l.repository('o/r','0.9.0',ff),'https://github.com/o/r/issues/new?template=bug_report.yml&version=0.9.0&browser=Firefox+140.0');
a.equal(b('Mozilla/5.0 Chrome/140.0.0.0 Safari/537.36 Edg/140.0.0.0'),'Edge 140.0.0.0');
a.equal(b('Mozilla/5.0 Chrome/140.0.0.0 Safari/537.36'),'Chrome 140.0.0.0');
console.log('links ok');
