'use strict';
globalThis.MedicScan=async function scan({target,query='',file='',forks=[],sort='stargazers',limit=12,budget=40,token='',fetcher=globalThis.fetch,signal,progress=()=>{}}) {
  const {repo,source,options,evaluate,normalize,fingerprint}=ForkMedic
  const {base,type,number}=source(target)
  if(![limit,budget].every(Number.isInteger)||limit<1||limit>500||budget<2||budget>1500)throw Error('Use 1–500 forks and 2–1500 requests.')
  if(!['newest','oldest','stargazers','watchers'].includes(sort))throw Error('Unknown fork ordering.')
  const list=[...new Set(forks.map(x=>repo(x).toLowerCase()))]
  if(list.length>limit)throw Error('Increase the fork limit or remove manual entries.')
  let requests=0,exhausted=false
  const rows=[],warnings=[],reference=[]
  const root='https://api.github.com/repos/'
  async function get(route) {
    signal?.throwIfAborted()
    if(requests>=budget||exhausted)throw Error('Request budget or GitHub quota exhausted.')
    progress({requests:++requests,done:rows.length})
    const headers={Accept:'application/vnd.github+json'}
    if(token)headers.Authorization='Bearer '+token
    const timeout=AbortSignal.timeout(30000)
    const response=await fetcher(root+route,{headers,credentials:'omit',redirect:'error',signal:signal?AbortSignal.any([signal,timeout]):timeout})
    if(response.headers.get('x-ratelimit-remaining')==='0')exhausted=true
    if(!response.ok){
      if([401,403,429].includes(response.status))exhausted=true
      const note={401:'Invalid token',403:'Access denied or rate limited',404:'Not found or no common history',429:'Rate limited'}[response.status]
      throw Error((note||'GitHub request failed')+' (HTTP '+response.status+')')
    }
    return response.json()
  }
  const up=await get(base)
  if(repo(up.full_name).toLowerCase()!==base.toLowerCase()||!up.default_branch)throw Error('Unexpected upstream response.')
  if(number){
    const work=await get(base+'/issues/'+number)
    if(!query)query=String(work.title||'').slice(0,400)
    if(type==='pull'){
      if(!work.pull_request)throw Error('Expected a pull request.')
      for(let page=1;page<=3;page++){
        const patches=await get(base+'/pulls/'+number+'/files?per_page=100&page='+page)
        if(!Array.isArray(patches))throw Error('Invalid pull request files.')
        for(const f of patches)if(!file||f.filename===file||f.previous_filename===file)
          reference.push({filename:f.filename,hash:await fingerprint(f)})
        if(patches.length<100)break
        if(page===3)throw Error('Reference patch is too large. Use a file or symptom search instead.')
      }
      if(!reference.length)throw Error('No matching path in that pull request.')
      if(reference.some(f=>!f.hash))warnings.push('Some reference patches cannot be fingerprinted. Check for binary or truncated changes.')
    }
  }
  const goal=options({query,file,reference})
  const seen=new Set(), upstreamBlobs=new Map()
  async function compare(meta){
    const name=repo(meta.full_name)
    if(seen.has(name.toLowerCase()))return
    seen.add(name.toLowerCase())
    if(!meta.default_branch)throw Error('Missing default branch.')
    const branch=(n,b)=>n.split('/')[0]+':'+encodeURIComponent(b)
    const route=base+'/compare/'+branch(base,up.default_branch)+'...'+branch(name,meta.default_branch)
    const diff=await get(route)
    if(!Array.isArray(diff.files)||!Array.isArray(diff.commits))throw Error('Missing comparison data.')
    // Behind-only forks have no unique commit in this response.
    if(diff.ahead_by===0)diff.headSha=diff.merge_base_commit?.sha
    const change=goal.file&&diff.files.find(f=>f.filename===goal.file&&!['removed','renamed'].includes(f.status))
    const rev=diff.base_commit?.sha
    if(change?.sha&&/^[a-f0-9]{40,64}$/.test(rev)){
      if(!upstreamBlobs.has(rev)){
        const filename=goal.file.split('/').map(encodeURIComponent).join('/')
        try{
          const blob=await get(base+'/contents/'+filename+'?ref='+rev)
          upstreamBlobs.set(rev,blob.type==='file'?blob.sha:null)
        }catch(e){
          signal?.throwIfAborted()
          upstreamBlobs.set(rev,null)
          if(!e.message.includes('(HTTP 404)'))warnings.push('Could not verify the upstream file at '+rev.slice(0,8))
        }
      }
      diff.upstreamSame=upstreamBlobs.get(rev)===change.sha
    }
    rows.push(await evaluate(meta,diff,goal))
  }
  async function one(item){
    try{
      const meta=typeof item==='string'?await get(item):item
      if(typeof item==='string'){
        if(repo(meta.full_name).toLowerCase()!==item||!meta.fork||![meta.parent,meta.source].some(x=>x?.full_name?.toLowerCase()===base.toLowerCase()))
          throw Error('Not a verified fork of this upstream.')
      }
      await compare(meta)
    }catch(e){
      signal?.throwIfAborted()
      if(exhausted||requests>=budget)throw e
      warnings.push((item.full_name||item)+' · '+e.message)
    }
  }
  try{
    if(list.length){
      for(const item of list)await one(item)
    }else{
      const per=Math.min(limit,100)
      for(let page=1;page<=Math.ceil(limit/per);page++){
        const batch=await get(base+'/forks?sort='+sort+'&per_page='+per+'&page='+page)
        if(!Array.isArray(batch))throw Error('Missing fork data.')
        for(const item of batch.slice(0,limit-(page-1)*per))await one(item)
        if(batch.length<per)break
      }
    }
  }catch(e){
    signal?.throwIfAborted()
    if(!rows.length)throw e
    warnings.push(e.message)
  }
  if(rows.some(r=>r.risks.includes('Comparison may be truncated')))warnings.push('At least one comparison was capped. Inspect the full diff locally.')
  if(!rows.length&&warnings.length)throw Error(warnings[0])
  if(new Set(rows.map(r=>r.baseSha).filter(Boolean)).size>1)warnings.push('Upstream changed during this scan. Repeat before comparing rankings.')
  return normalize({version:1,base,mode:'github',at:new Date().toISOString(),ref:number?type+' #'+number:'',
    query:goal.query,file:goal.file,requests,warnings,partial:warnings.length>0,rows})
}
