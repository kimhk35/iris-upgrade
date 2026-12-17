const fs = require('fs'), src = fs.readFileSync(process.argv[2], 'utf8');
const a = src.indexOf('const THEMES = ['), b = src.indexOf('\n  ];', a);
const T = new Function('return ' + src.slice(src.indexOf('[', a), b + 4))();
console.log(JSON.stringify(T.map((t) => ({ name: t.name, v: { base: t.vars['--base'], surface: t.vars['--surface'], raised: t.vars['--raised'], ink: t.vars['--ink'], ink2: t.vars['--ink-2'], iris: t.vars['--iris'], iris2: t.vars['--iris-2'] } }))));
