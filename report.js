'use strict';
globalThis.MedicReport=(()=>{
  const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
  const url=ForkMedic.compareLink
  function facts(r){
    return r.ahead+' ahead · '+r.behind+' behind · '+r.files+' file(s)'+(r.family?' · edit family '+r.family:'')
  }
  function detail(data,r) {
    const link=url(data,r)
    return '<div class="heading"><h2>'+esc(r.name)+'</h2>'+(link?'<a target="_blank" rel="noopener noreferrer" href="'+esc(link)+'">Inspect on GitHub ↗</a>':'')+'</div>'+
      '<p>'+esc(r.branch)+' · '+facts(r)+'</p><p>Last '+(data.mode==='local'?'commit':'push')+' · '+esc(r.pushed.slice(0,10)||'unknown')+
      (data.mode==='local'?'':' · '+r.stars+' stars')+'</p>'+
      '<h3>Evidence · '+r.score+'/100</h3><ul>'+(r.reasons.length?r.reasons.map(x=>'<li>'+esc(x)+'</li>').join(''):'<li>No matching evidence</li>')+'</ul>'+
      (r.risks.length?'<div class="risk"><b>Check before adopting</b><ul>'+r.risks.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul></div>':'')+
      (r.matches.length?'<h3>Relevant paths</h3>'+r.matches.map(f=>'<div class="file"><code>'+esc(f.path)+'</code> · '+esc(f.status)+' <b>+'+f.added+' −'+f.removed+'</b><br><small>'+esc(f.words.join(' · '))+' '+(f.hash?' · edit '+f.hash.slice(0,12):'')+'</small></div>').join(''):'')+
      (r.examples.length?'<h3>Matching commit subjects</h3>'+r.examples.map(e=>'<p>'+(link&&e.sha?'<a href="https://github.com/'+r.name+'/commit/'+e.sha+'" target="_blank" rel="noopener noreferrer">'+e.sha.slice(0,8)+'</a> ':'')+esc(e.title)+'</p>').join(''):'')+
      (r.baseSha?'<details><summary>Revisions</summary><p>Base <code>'+r.baseSha+'</code><br>Common ancestor <code>'+r.mergeBase+'</code><br>Head <code>'+r.headSha+'</code></p></details>':'')
  }
  function html(d){
    return '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>ForkMedic</title><style>body{background:#f2f6f4;color:#152938;font:16px/1.5 system-ui;max-width:840px;margin:auto;padding:24px;overflow-wrap:anywhere}article{background:white;padding:18px;margin:18px 0;border-left:5px solid #137768}.risk{padding:12px;background:#fff3dc}a{color:#086353}</style><h1>ForkMedic · '+esc(d.base)+'</h1><p>'+esc([d.mode,d.at,d.ref,d.query,d.file].filter(Boolean).join(' · '))+'</p><p>Ranked by matching evidence. Test before adopting. Scores are not probabilities.</p>'+
      (d.partial?'<p class="risk">Incomplete · '+esc(d.warnings.join(' '))+'</p>':'')+
      d.rows.map(r=>'<article>'+detail(d,r)+'</article>').join('')+'</html>'
  }
  function markdown(d){
    const safe=x=>esc(x).replace(/([\\\x60*_{}\[\]()#+!|~])/g,'\\$1')
    return ['# ForkMedic · '+safe(d.base),'',safe([d.mode,d.at,d.ref,d.query,d.file].filter(Boolean).join(' · ')),'',
      d.partial?'**Incomplete** '+d.warnings.map(safe).join(' · '):'Sampled comparisons. Verify each candidate manually.',
      ...d.rows.flatMap(r=>['','## '+safe(r.name)+' · '+r.score+'/100','',facts(r),'',
        ...r.reasons.map(x=>'- '+safe(x)),...r.risks.map(x=>'- Check: '+safe(x)),
        ...r.matches.map(f=>'- '+safe(f.path)+' (+'+f.added+' −'+f.removed+')'),
        '',url(d,r)?'[Review comparison]('+url(d,r)+')':r.headSha?'Head '+r.headSha:'Review locally'])].join('\n')+'\n'
  }
  return {esc,detail,html,markdown}
})()
