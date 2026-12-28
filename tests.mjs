import './core.js'
import './github.js'
import './demo.js'
import './report.js'
import {local} from './local.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import {execFileSync,spawnSync} from 'node:child_process'
import {mkdtempSync,readFileSync,writeFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
const {source,repo,options,evaluate,normalize,fingerprint,compareLink}=ForkMedic
const meta={full_name:'branch/tool',default_branch:'fix/one',stargazers_count:10}
const upstream={full_name:'lab/tool',default_branch:'main'}
const patch={filename:'src/file.js',additions:1,deletions:1,patch:'@@ -1 +1 @@\n-old\n+timezone'}
const diff={ahead_by:1,behind_by:2,base_commit:{sha:'b'.repeat(40)},commits:[{sha:'e'.repeat(40),commit:{message:'Handle midnight'}}],files:[patch]}
const run=(fn,opts={})=>MedicScan({target:'lab/tool',query:'timezone midnight',fetcher:fn,...opts})
const respond=data=>Response.json(data)
test('normalize repo, URLs and paths',()=>{
  assert.deepEqual(source('https://github.com/lab/tool/pull/5/files'),{type:'pull',base:'lab/tool',number:5})
  assert.equal(source('https://github.com/lab/tool/issues/13#start').number,13)
  for(const bad of ['..','a/..','a/b/c','a/b?x','https://example.net/x/y'])assert.throws(()=>repo(bad))
  assert.throws(()=>options({file:'../x'}));assert.throws(()=>options({query:'fix bug'}))
})
test('fingerprints match changed lines across offsets but preserve indentation and path',async()=>{
  const h=await fingerprint(patch)
  assert.equal(h.length,64)
  assert.equal(h,await fingerprint({...patch,patch:'@@ -90 +95 @@ context\n abc\n-old\n+timezone'}))
  assert.notEqual(h,await fingerprint({...patch,filename:'other'}))
  assert.notEqual(h,await fingerprint({...patch,patch:patch.patch+' '}))
  assert.equal(await fingerprint({...patch,additions:4}),'')
  assert.equal(await fingerprint({...patch,patch:undefined}),'')
})
test('raw keyword evidence distinguishes diff and commit title',async()=>{
  const r=await evaluate(meta,diff,{query:'timezone midnight'})
  assert.equal(r.score,33);assert.ok(r.matches[0].words.includes('timezone'))
  assert.match(r.examples[0].title,/midnight/)
  assert.equal((await evaluate(meta,diff,{query:'timezone',file:'other'})).score,0)
})
test('reverted change with matching subject gets zero',async()=>{
  const r=await evaluate(meta,{...diff,files:[]},{query:'midnight'})
  assert.equal(r.score,0);assert.match(r.risks.join(' '),/No net/)
})
test('same edit family wins over stars, ties prefer lower divergence',()=>{
  const d=normalize(forkDemo)
  assert.equal(d.rows[0].name,'river/pocket-calendar');assert.equal(d.rows[0].family,d.rows[1].family)
  assert.equal(d.rows.at(-1).stars,244)
})
test('reference requires every expected file for a full match',async()=>{
  const ref={filename:patch.filename,hash:await fingerprint(patch)}
  assert.equal((await evaluate(meta,diff,{reference:[ref]})).full,true)
  assert.equal((await evaluate(meta,diff,{reference:[ref,{filename:'b',hash:''}]})).full,false)
})
test('cross-fork compare encodes slash branches and never forwards credentials to redirects',async()=>{
  const calls=[]
  const report=await run(async(u,o)=>{
    calls.push(u);assert.equal(o.redirect,'error');assert.equal(new URL(u).origin,'https://api.github.com')
    return respond([upstream,[meta],diff][calls.length-1])
  },{token:'fake-secret'})
  assert.match(calls[2],/compare\/lab:main\.\.\.branch:fix%2Fone/)
  assert.ok(!JSON.stringify(report).includes('fake-secret'))
  assert.match(compareLink(report,report.rows[0]),/compare\/b{40}/)
})
test('pull request mode retrieves title and stable reference evidence',async()=>{
  const replies=[upstream,{title:'timezone midnight',pull_request:{}},[patch],[meta],diff]
  const d=await run(async()=>respond(replies.shift()),{target:'https://github.com/lab/tool/pull/12',query:''})
  assert.equal(d.rows[0].full,true);assert.equal(d.query,'timezone midnight')
})
test('issue mode infers terms and manual forks must be verified',async()=>{
  const replies=[upstream,{title:'timezone'}, {...meta,fork:true,parent:upstream},diff]
  const d=await run(async()=>respond(replies.shift()),{target:'https://github.com/lab/tool/issues/10',forks:['branch/tool'],query:''})
  assert.equal(d.query,'timezone')
  await assert.rejects(run(async()=>respond(upstream),{forks:['wrong/fork']}),/verified fork/)
})
test('recover from one missing fork, record truncated and budget-limited results',async()=>{
  const more={...meta,full_name:'another/tool'}
  const responses=[respond(upstream),respond([meta,more]),new Response('',{status:404}),respond(diff)]
  const one=await run(async()=>responses.shift())
  assert.ok(one.partial);assert.equal(one.rows.length,1)
  const capped=[upstream,[meta,more],diff]
  const two=await run(async()=>respond(capped.shift()),{budget:3})
  assert.ok(two.partial);assert.equal(two.rows.length,1)
  const trunc=[upstream,[meta],{...diff,ahead_by:251}]
  assert.ok((await run(async()=>respond(trunc.shift()))).partial)
})
test('handles paging, cancellation and denied access',async()=>{
  let pages=0
  const d=await run(async u=>{
    if(u.includes('/forks?')){pages++;return respond(Array.from({length:100},(_,i)=>({...meta,full_name:'fork'+pages+i+'/tool'})))}
    return respond(u.includes('compare')?diff:upstream)
  },{limit:101,budget:105})
  assert.equal(pages,2);assert.equal(d.rows.length,101)
  await assert.rejects(run(()=>assert.fail(),{signal:AbortSignal.abort()}))
  await assert.rejects(run(async()=>new Response('',{status:403})),/403/)
})
test('malformed imports cannot inject links into reports',()=>{
  assert.throws(()=>normalize({...forkDemo,rows:[{name:'javascript:foo'}]}))
  const d=normalize({...forkDemo,rows:[{name:'one/two',risks:['<img src=x>'],branch:'<script>bad()'}]})
  assert.doesNotMatch(MedicReport.html(d),/<img|<script>/)
})
test('real git history with cherry-pick, regression, build file change and reversion',async t=>{
  const cwd=mkdtempSync(join(tmpdir(),'forkmedic-'))
  t.after(()=>rmSync(cwd,{recursive:true,force:true}))
  const git=(...args)=>execFileSync('git',['-c','user.name=Test','-c','user.email=test@example.invalid','-c','commit.gpgsign=false','-c','core.autocrlf=false',...args],{cwd,encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim()
  const file='date file.js'
  const commit=(msg,body,path=file)=>{writeFileSync(join(cwd,path),body);git('add',path);git('commit','-qm',msg)}
  git('init','-b','main');commit('base','date\n')
  git('switch','-c','fix');commit('timezone','midnight\n')
  git('switch','-c','other','main');commit('add metadata','{}','package.json')
  git('cherry-pick','fix')
  git('switch','-c','reverted','fix');commit('revert timezone','date\n')
  git('switch','-c','wrong','main');commit('wrong adjustment','bad\n')
  git('switch','main');commit('update docs','test','README')
  git('switch','-c','parallel','fix');commit('same as main','test','README');git('switch','main')
  const same=await local({cwd,base:'main',refs:['parallel'],file:'README'})
  assert.equal(same.rows[0].score,0);assert.ok(same.rows[0].upstreamSame)
  const original=git('rev-parse','HEAD')
  const a=await local({cwd,base:'main',refs:['wrong','fix','other','reverted'],query:'timezone',file,reference:'fix'})
  const find=name=>a.rows.find(r=>r.name===name)
  assert.ok(find('fix').full);assert.ok(find('other').full)
  assert.notEqual(find('fix').headSha,find('other').headSha)
  assert.ok(find('fix').family);assert.equal(find('fix').family,find('other').family)
  assert.match(find('other').risks.join(' '),/build/)
  assert.equal(find('reverted').score,0);assert.equal(find('wrong').full,false)
  assert.equal(git('rev-parse','HEAD'),original);assert.equal(git('status','--porcelain'),'')
  const output=spawnSync(process.execPath,['cli.mjs','--local',cwd,'--base','main','--refs','fix,wrong','--file',file,'--reference','fix'],{encoding:'utf8'})
  assert.equal(output.status,0,output.stderr)
  assert.match(output.stdout,/1\/1 reference file edits match/)
})
test('CLI mode validation',()=>{
  const run=(...args)=>spawnSync(process.execPath,['cli.mjs',...args],{encoding:'utf8'})
  assert.equal(run('--demo').status,0);assert.equal(run('--demo','--file','x').status,2)
  assert.equal(run('--demo','--bad').status,2)
})
test('upstream blob comparison is cached and suppresses integrated changes',async()=>{
  const changed={...diff,files:[{...patch,sha:'f'.repeat(40)}]}
  const requests=[]
  const a=await run(async u=>{
    requests.push(u)
    if(u.includes('contents/'))return respond({type:'file',sha:'f'.repeat(40)})
    if(u.includes('compare/'))return respond(changed)
    return respond(u.includes('forks?')?[meta,{...meta,full_name:'third/tool'}]:upstream)
  },{file:patch.filename})
  assert.equal(requests.filter(u=>u.includes('/contents/')).length,1)
  assert.ok(a.rows.every(r=>r.score===0&&r.upstreamSame))
})
test('dashboard supports pairing, search, offline file loading and reset with mocked DOM',async()=>{
  const html=readFileSync('index.html','utf8')
  const controls=new Map(Array.from(html.matchAll(/ id="([^"]+)"/g),m=>[m[1],{value:'',querySelector:()=>null}]))
  const get=id=>controls.get(id)
  globalThis.document={getElementById:get}
  await import('./ui.js')
  assert.match(get('results').innerHTML,/river\/pocket-calendar/)
  for(const i of [0,1])get('results').onchange({target:{checked:true,dataset:{pick:i}}})
  assert.equal(get('details').innerHTML.match(/<article>/g).length,2)
  get('find').value='sky';get('find').oninput()
  assert.doesNotMatch(get('results').innerHTML,/river/)
  get('upload').files=[{size:100,text:async()=>readFileSync('sample.json','utf8')}]
  await get('upload').onchange()
  assert.match(get('results').innerHTML,/chusiang/)
  get('example').onclick()
  assert.match(get('overview').innerHTML,/Fictional demo/)
  delete globalThis.document
})

test('five public fork records replay with documented metadata and upstream 404',async()=>{
  const d=JSON.parse(readFileSync('sample.json','utf8'))
  const list=d.rows.map(r=>({full_name:r.name,default_branch:r.branch,stargazers_count:r.stars}))
  let i=0
  const a=await MedicScan({target:d.base,file:d.file,limit:5,fetcher:async path=>{
    if(path.includes('/contents/'))return new Response('',{status:404})
    if(path.includes('/forks?'))return respond(list)
    if(!path.includes('/compare/'))return respond({full_name:d.base,default_branch:'master'})
    const r=d.rows[i++]
    const files=r.ahead?[{filename:d.file,status:'added',sha:'43a6a83f13196f2ed53e1fe39801cc8ea493c357',additions:530,deletions:0},...Array(10).fill({filename:'other'})]:[]
    return respond({ahead_by:r.ahead,behind_by:r.behind,base_commit:{sha:r.baseSha},merge_base_commit:{sha:r.mergeBase},files,commits:Array(r.ahead).fill({sha:r.headSha})})
  }})
  assert.equal(a.requests,8) // upstream + list + 5 comparisons + 1 current-file lookup
  assert.equal(a.rows[0].name,'chusiang/the-art-of-command-line')
  assert.equal(a.rows[0].score,30);assert.equal(a.rows.filter(r=>r.score).length,1)
  assert.equal(a.rows[0].matches[0].hash,'')
  assert.match(compareLink(a,a.rows[0]),/chusiang:daf95b31/)
})
