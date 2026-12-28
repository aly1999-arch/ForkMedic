import './core.js'
import {execFileSync} from 'node:child_process'
// Only use a trusted local clone. Never fetch, switch branches or execute project code.
export async function local({cwd,base,refs,query,file,reference}){
  if(!refs.length||refs.length>100)throw Error('Specify 1–100 local refs.')
  const git=(...args)=>execFileSync('git',['--no-pager','-c','color.ui=false','-c','core.fsmonitor=false','--literal-pathspecs',...args],
    {cwd,windowsHide:true,timeout:30000,maxBuffer:16*1024*1024,encoding:'utf8',stdio:['ignore','pipe','pipe']})
  function resolve(ref){
    if(!ref||ref.startsWith('-')||/[\0\r\n]/.test(ref))throw Error('Invalid Git ref.')
    const hash=git('rev-parse','--verify','--end-of-options',ref+'^{commit}').trim()
    if(!/^[0-9a-f]{40,64}$/.test(hash))throw Error('Cannot resolve ref.')
    return hash
  }
  const upstream=resolve(base)
  function diff(start,end,required){
    const args=['diff','--no-ext-diff','--no-textconv','--no-renames','--no-color']
    const files=git(...args,'--numstat','-z',start,end,'--').split('\0').filter(Boolean).map(line=>{
      const [a,d,...parts]=line.split('\t')
      return {filename:parts.join('\t'),additions:Number(a)||0,deletions:Number(d)||0,status:a==='-'?'binary':'changed'}
    })
    if(required)files.sort((a,b)=>Number(b.filename===required)-Number(a.filename===required))
    for(const f of files.slice(0,100)){
      if(f.status==='binary'||(required&&f.filename!==required)||f.additions+f.deletions>10000)continue
      f.patch=git(...args,'--unified=0',start,end,'--',f.filename)
      if(f.patch.includes('deleted file mode'))f.status='removed'
      if(f.patch.includes('new file mode'))f.status='added'
    }
    return files
  }
  const {options,evaluate,normalize,fingerprint}=ForkMedic
  let patches=[]
  if(reference){
    const ref=resolve(reference)
    const all=diff(git('merge-base',upstream,ref).trim(),ref,file)
    if(all.length>100&&!file)throw Error('Limit reference to one path for changes above 100 files.')
    for(const f of all)if(!file||file===f.filename)patches.push({filename:f.filename,hash:await fingerprint(f)})
    if(!patches.length||patches.some(f=>!f.hash))throw Error('Reference needs a complete text difference from the common base.')
  }
  const goal=options({query,file,reference:patches})
  const rows=[],warnings=[]
  for(const name of new Set(refs)){
    try{
      const head=resolve(name)
      const merge=git('merge-base',upstream,head).trim()
      const [behind,ahead]=git('rev-list','--left-right','--count',upstream+'...'+head).trim().split(/\s+/).map(Number)
      const files=diff(merge,head,goal.file)
      const blob=rev=>git('ls-tree','-z',rev,'--',goal.file).split('\t')[0].split(' ')[2]
      const headBlob=goal.file&&blob(head)
      const upstreamSame=!!headBlob&&headBlob===blob(upstream)
      const log=git('log','--no-show-signature','-250','--format=%H %s',upstream+'..'+head,'--').trim().split('\n').filter(Boolean)
      const commits=log.reverse().map(line=>({sha:line.split(' ')[0],commit:{message:line.slice(line.indexOf(' ')+1)}}))
      const pushed_at=git('log','-1','--format=%cI',head,'--').trim()
      rows.push(await evaluate({full_name:name,default_branch:name,pushed_at},{files,commits,upstreamSame,ahead_by:ahead,behind_by:behind,headSha:head,
        base_commit:{sha:upstream},merge_base_commit:{sha:merge},capped:files.length>100||files.some(f=>!f.patch&&f.status!=='binary'&&(!goal.file||goal.file===f.filename))},goal))
    }catch{warnings.push(name+' · Cannot compare. Check shared history, ref name and diff size.')}
  }
  if(!rows.length)throw Error('No local refs could be compared. Verify the clone and ref names.')
  if(rows.some(r=>r.risks.includes('Comparison may be truncated')))warnings.push('Some comparisons exceed the analysis limits.')
  return normalize({version:1,mode:'local',base,at:new Date().toISOString(),ref:reference,query:goal.query,file:goal.file,rows,warnings,partial:!!warnings.length})
}
