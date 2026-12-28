'use strict';
(() => {
  const $=id=>document.getElementById(id)
  const {esc,detail,html,markdown}=MedicReport
  let data, focus=0, selected=[], controller
  const notify=text=>$('alert').textContent=text
  function show(raw) {
    data=ForkMedic.normalize(raw)
    focus=0;selected=[];$('find').value='';$('positive').checked=false
    const {base,mode,rows,requests,file,query,ref,at}=data
    const stats=[[rows.length,'Forks compared'],[rows.filter(r=>r.score).length,'With evidence'],
      [new Set(rows.map(r=>r.family).filter(Boolean)).size,'Shared edit families'],[requests,'API requests']]
    $('overview').innerHTML='<h2>'+esc(base)+'</h2><p>'+esc([mode==='demo'?'Fictional demo':mode,ref,file,query,at].filter(Boolean).join(' · '))+'</p>'+
      '<div class="stats">'+stats.map(([v,k])=>'<span><b>'+v+'</b>'+k+'</span>').join('')+'</div>'+
      (data.partial?'<div class="risk">Incomplete · '+esc(data.warnings.join(' · '))+'</div>':'')
    render()
  }
  function render() {
    const q=$('find').value.trim().toLowerCase()
    const rows=data.rows.map((r,i)=>({r,i})).filter(({r})=>
      (!$('positive').checked||r.score)&&[r.name,...r.matches.map(f=>f.path)].some(x=>x.toLowerCase().includes(q)))
    if(!rows.some(x=>x.i===focus))focus=rows[0]?.i
    $('results').innerHTML=rows.map(({r,i})=>'<tr class="'+((selected.length?selected.includes(i):focus===i)?'active':'')+'">'+
      '<td><input type="checkbox" aria-label="Compare '+esc(r.name)+'" data-pick="'+i+'" '+(selected.includes(i)?'checked':selected.length>=2?'disabled':'')+'></td>'+
      '<td><button data-item="'+i+'">'+esc(r.name)+'</button> '+(r.family?'<span>Family '+r.family+'</span>':'')+
      '<small>'+esc(r.branch)+'</small></td><td>'+r.score+'<meter max="100" value="'+r.score+'"></meter>'+(r.upstreamSame?'<small>Already upstream</small>':r.full?'<small>Reference match</small>':'')+'</td>'+
      '<td>'+r.ahead+'</td><td>'+r.behind+'</td><td>'+r.files+'</td><td>'+esc(r.pushed.slice(0,10)||'—')+'</td></tr>').join('')||
      '<tr><td colspan="7">No forks match. Check your filters or try a different sample.</td></tr>'
    const list=selected.length?selected:focus===undefined?[]:[focus]
    $('details').innerHTML=list.map(i=>'<article>'+detail(data,data.rows[i])+'</article>').join('')
    $('selected').textContent=selected.length===2?'Side-by-side review':selected.length?'Choose a second fork':'Evidence review'
    $('clear').disabled=!selected.length
  }
  $('results').onclick=e=>{
    const button=e.target.closest('[data-item]')
    if(!button)return
    selected=[];focus=Number(button.dataset.item);render()
    $('results').querySelector('[data-item="'+focus+'"]')?.focus()
  }
  $('results').onchange=e=>{
    const i=Number(e.target.dataset.pick)
    selected=e.target.checked?[...selected,i].slice(0,2):selected.filter(x=>x!==i)
    render();$('results').querySelector('[data-pick="'+i+'"]')?.focus()
  }
  $('clear').onclick=()=>{selected=[];render()}
  $('find').oninput=$('positive').onchange=()=>{selected=[];render()}
  $('example').onclick=()=>{notify('');show(forkDemo)}
  $('fill').onclick=()=>{
    $('target').value='jlevy/the-art-of-command-line';$('file').value='README-zh-tw.md';$('query').value='translation'
    $('forks').value='';$('order').value='stargazers';$('limit').value='5';$('budget').value='12'
  }
  $('scan').onsubmit=async e=>{
    e.preventDefault()
    if(controller)return
    controller=new AbortController();$('stop').hidden=false;$('go').hidden=true;$('open').disabled=$('example').disabled=true
    try{
      const raw=await MedicScan({target:$('target').value,query:$('query').value,file:$('file').value,
        limit:+$('limit').value,budget:+$('budget').value,sort:$('order').value,
        forks:$('forks').value.split(',').map(x=>x.trim()).filter(Boolean),signal:controller.signal,
        progress:p=>notify('Reading GitHub · '+p.done+' compared · '+p.requests+' requests. Previous results remain below.')})
      show(raw);notify('')
    }catch(error){notify((controller.signal.aborted?'Scan stopped':error.message)+' · Previous results retained.')}
    finally{controller=null;$('stop').hidden=true;$('go').hidden=false;$('open').disabled=$('example').disabled=false}
  }
  $('stop').onclick=()=>controller?.abort()
  $('open').onclick=()=>$('upload').click()
  $('upload').onchange=async()=>{
    const file=$('upload').files[0];if(!file)return
    try {
      if(file.size>32000000)throw Error()
      show(JSON.parse((await file.text()).replace(/^\uFEFF/,'')));notify('')
    }catch{notify('Choose a valid ForkMedic snapshot below 32 MB.')}
    $('upload').value=''
  }
  for(const [ext,fn] of Object.entries({html,md:markdown,json:d=>JSON.stringify(d,null,2)})){
    $(ext).onclick=()=>{
      const a=document.createElement('a')
      a.href=URL.createObjectURL(new Blob([fn(data)],{type:'application/octet-stream'}))
      a.download='forkmedic.'+ext;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
    }
  }
  show(forkDemo)
})()
