'use strict';
globalThis.ForkMedic=(()=>{
  const fail=m=>{throw Error(m)}
  const text=(x,n=200)=>String(x??'').replace(/[\x00-\x1f\x7f]/g,' ').slice(0,n)
  const count=x=>Number.isSafeInteger(x)&&x>=0?x:0
  const sha=x=>/^[a-f0-9]{40,64}$/i.test(x)?x:''
  function repo(x){
    const s=String(x).trim().replace(/^https:\/\/github\.com\//i,'').replace(/\/$/,'').replace(/\.git$/,'')
    if(!/^[A-Za-z0-9][\w-]{0,99}\/[\w.-]{1,150}$/.test(s)||/\/\.{1,2}$/.test(s))fail('Enter owner/repository or a GitHub URL.')
    return s
  }
  function source(value){
    const match=/^https:\/\/github\.com\/([^/]+\/[^/]+)\/(issues|pull)\/([1-9]\d{0,9})(?:[/?#].*)?$/i.exec(String(value).trim())
    return match?{base:repo(match[1]),type:match[2].toLowerCase(),number:+match[3]}:{base:repo(value)}
  }
  function path(x){
    const s=String(x||'').trim().replace(/\\/g,'/').replace(/^\.\//,'')
    if(s.length>500 || /(^\/|[\x00-\x1F]|(^|\/)\.\.(\/|$))/.test(s))fail('Use a relative file path, e.g. src/parser.js.')
    return s
  }
  const ignored=new Set('bug fix with the for when from some this that issue error add and fails not does how into new are its our should can using pull request'.split(' '))
  function terms(q){
    return [...new Set((String(q||'').toLowerCase().match(/[\p{L}\p{N}_]{2,}/gu)||[]).filter(w=>w.length<=64&&!ignored.has(w)))].slice(0,12)
  }
  function options({query='',file='',reference=[]}={}){
    file=path(file)
    if(String(query||'').length>400)fail('Use a query under 401 characters.')
    if(!file&&!terms(query).length&&!reference.length)fail('Enter a specific symptom, changed file or reference patch.')
    return {query:text(query,400),file,reference}
  }
  // Ignore line offsets and context. Preserve indentation and +/- order.
  function changes(patch){
    if(!patch)return []
    let hunk=false
    const lines=[]
    for(const line of patch.replace(/\r\n/g,'\n').split('\n')){
      if(line.startsWith('@@ ')){hunk=true;continue}
      if(hunk&&/^[+-]/.test(line))lines.push(line)
    }
    return lines
  }
  async function fingerprint(file){
    const lines=changes(file.patch)
    const added=lines.filter(l=>l[0]==='+').length
    if(file.patch?.includes('\\ No newline at end of file')||!lines.length||added!==file.additions||lines.length-added!==file.deletions || !globalThis.crypto?.subtle)return ''
    const bytes=new TextEncoder().encode(JSON.stringify([file.filename,lines]))
    const hash=await globalThis.crypto.subtle.digest('SHA-256',bytes)
    return Array.from(new Uint8Array(hash),v=>v.toString(16).padStart(2,'0')).join('')
  }
  const matchWords=(words,x)=>words.filter(w=>String(x).toLowerCase().includes(w))
  async function evaluate(meta,comparison,goal){
    const words=terms(goal.query), files=comparison.files||[], commits=comparison.commits||[]
    const reference=goal.reference||[], wanted=goal.file
    const ahead=count(comparison.ahead_by),behind=count(comparison.behind_by)
    const subject=files.filter(f=>!wanted||f.filename===wanted||f.previous_filename===wanted)
    const exact=!!wanted&&subject.length>0
    const reasons=[],risks=[],matches=[],hints=new Set(),messages=new Set(),hashes=[]
    const current=new Map()
    let unavailable=0
    for(const f of subject){
      const hash=await fingerprint(f)
      if(hash){hashes.push(hash);current.set(f.filename,hash)} else unavailable++
      const delta=changes(f.patch).join('\n')
      const wordsHere=matchWords(words,f.filename+'\n'+delta)
      wordsHere.forEach(w=>hints.add(w))
      if(wanted||wordsHere.length||reference.some(r=>r.filename===f.filename))matches.push({
        path:f.filename,status:f.status,added:count(f.additions),removed:count(f.deletions),words:wordsHere,hash})
    }
    const examples=[]
    for(const c of [...commits].reverse()){
      const title=String(c.commit?.message||'').split('\n')[0]
      const hits=matchWords(words,title)
      if(hits.length){
        hits.forEach(w=>messages.add(w))
        if(examples.length<5)examples.push({sha:sha(c.sha),title:text(title,160)})
      }
    }
    const same=reference.filter(f=>f.hash&&current.get(f.filename)===f.hash).length
    const full=same>0&&same===reference.length
    if(reference.length)reasons.push(same+'/'+reference.length+' reference file edits match')
    if(exact)reasons.push('Requested path changed')
    if(hints.size)reasons.push('Changed lines or paths · '+[...hints].join(', '))
    if(messages.size)reasons.push('Commit subjects · '+[...messages].join(', '))
    if(!ahead)risks.push('No commits ahead of upstream')
    if(ahead&&!files.length)risks.push('No net file changes returned')
    if(ahead&&!full&&!exact&&!hints.size&&messages.size)risks.push('Commit subject only. Verify that the edit survived later commits.')
    if(behind)risks.push(behind+' upstream commits missing')
    if(meta.archived)risks.push('Archived repository')
    if(meta.disabled)risks.push('Disabled repository')
    if(comparison.capped||files.length>=300||commits.length<ahead)risks.push('Comparison may be truncated')
    if(unavailable)risks.push(unavailable+' file(s) lack a verifiable text patch')
    if(files.some(f=>/(^|\/)(package(-lock)?\.json|pyproject\.toml|go\.mod|Cargo\.toml|requirements.*\.txt|Dockerfile|\.github\/workflows\/)/i.test(f.filename)))risks.push('Dependency, build or workflow files changed')
    if(subject.some(f=>f.status==='removed'))risks.push('Includes removed files')
    if(wanted&&!exact)risks.push('Requested path absent from returned diff')
    const upstreamSame=!!(wanted&&comparison.upstreamSame)
    if(upstreamSame)risks.unshift('Requested file already identical to upstream')
    const score=upstreamSame||!ahead||!files.length||(wanted&&!exact)?0:
      Math.min(100,(full?85:same?50:0)+(exact?30:0)+Math.round(45*hints.size/Math.max(words.length,1))+Math.round(20*messages.size/Math.max(words.length,1)))
    const group=hashes.length&&hashes.length===subject.length?hashes.sort().join(':'):''
    return {name:meta.full_name,branch:meta.default_branch,stars:count(meta.stargazers_count),pushed:meta.pushed_at||'',
      ahead,behind,files:files.length,upstreamSame,score,full,same,reasons,risks,group,matches:matches.slice(0,60),examples,
      baseSha:sha(comparison.base_commit?.sha),headSha:sha(comparison.headSha||commits.at(-1)?.sha),
      mergeBase:sha(comparison.merge_base_commit?.sha)}
  }
  // Revalidate imported reports. Never use external URLs from a snapshot.
  function normalize(data){
    if(data?.version!==1||!Array.isArray(data.rows)||data.rows.length>500)fail('Expected a ForkMedic v1 report.')
    const local=data.mode==='local'
    const strings=arr=>(arr||[]).slice(0,60).map(s=>text(s,300))
    const rows=data.rows.map(r=>({
      name:local?text(r.name):repo(r.name),branch:text(r.branch),stars:count(r.stars),pushed:text(r.pushed,30),
      ahead:count(r.ahead),behind:count(r.behind),files:count(r.files),upstreamSame:!!r.upstreamSame,score:Math.min(100,count(r.score)),full:!!r.full,same:count(r.same),
      reasons:strings(r.reasons),risks:strings(r.risks),group:/^[a-f0-9]{64}(?::[a-f0-9]{64})*$/.test(r.group)?r.group:'',
      matches:(r.matches||[]).slice(0,60).map(f=>({path:text(f.path,500),status:text(f.status,20),added:count(f.added),removed:count(f.removed),words:strings(f.words),hash:sha(f.hash)})),
      examples:(r.examples||[]).slice(0,5).map(e=>({sha:sha(e.sha),title:text(e.title)})),
      baseSha:sha(r.baseSha),headSha:sha(r.headSha),mergeBase:sha(r.mergeBase)
    })).sort((a,b)=>Number(a.upstreamSame)-Number(b.upstreamSame)||Number(b.full)-Number(a.full)||b.same-a.same||b.score-a.score||a.behind-b.behind||a.name.localeCompare(b.name))
    const groups=new Map()
    for(const r of rows)if(r.group&&r.score)groups.set(r.group,(groups.get(r.group)||0)+1)
    const ids=new Map()
    for(const r of rows)if(r.score&&groups.get(r.group)>1){
      if(!ids.has(r.group))ids.set(r.group,ids.size+1)
      r.family=ids.get(r.group)
    }
    return {version:1,base:local?text(data.base):repo(data.base),mode:['demo','local','github'].includes(data.mode)?data.mode:'sample',
      query:text(data.query,400),file:text(data.file,500),ref:text(data.ref),at:text(data.at),requests:count(data.requests),
      warnings:strings(data.warnings),partial:!!data.partial,rows}
  }
  function compareLink(data,r){
    if(data.mode!=='github'&&data.mode!=='sample')return ''
    if(!r.baseSha||!r.headSha||!r.ahead)return 'https://github.com/'+repo(r.name)
    return 'https://github.com/'+repo(data.base)+'/compare/'+r.baseSha+'...'+repo(r.name).split('/')[0]+':'+r.headSha
  }
  return {repo,source,terms,options,changes,fingerprint,evaluate,normalize,compareLink}
})()
