import './core.js'
import './github.js'
import './report.js'
import './demo.js'
import {local} from './local.mjs'
import {mkdirSync,writeFileSync,readFileSync} from 'node:fs'
import {join} from 'node:path'
async function main(args){
  const flags={},pos=[]
  const keys='query file forks limit budget sort input out local base refs reference'.split(' ')
  for(let i=0;i<args.length;i++){
    const a=args[i]
    if(!a.startsWith('--')){pos.push(a);continue}
    const k=a.slice(2)
    if(['help','demo'].includes(k))flags[k]=true
    else if(keys.includes(k)&&args[i+1]&&!args[i+1].startsWith('--'))flags[k]=args[++i]
    else throw Error('Unknown option or missing value. See --help.')
  }
  if(!args.length||flags.help){
    console.log('node cli.mjs OWNER/REPO | ISSUE_URL | PR_URL [--file PATH] [--query WORDS]\n  [--forks A/REPO,B/REPO] [--limit 12] [--budget 40] [--sort stargazers|newest|oldest|watchers]\nnode cli.mjs --local DIR --base main --refs ref1,ref2 [--reference ref3] [--file PATH] [--query WORDS]\nnode cli.mjs --demo | --input snapshot.json\nAll modes support --out DIR.')
    return
  }
  if(pos.length+['local','demo','input'].filter(k=>flags[k]).length!==1)throw Error('Choose one scan mode. See --help.')
  const mode=flags.demo?'demo':flags.input?'input':flags.local?'local':'github'
  const accepted={github:['query','file','forks','sort','limit','budget'],local:['local','base','refs','reference','file','query'],demo:['demo'],input:['input']}
  for(const k of Object.keys(flags))if(k!=='out'&&!accepted[mode].includes(k))throw Error('Option --'+k+' does not apply to '+mode+'.')
  const split=s=>(s||'').split(',').map(x=>x.trim()).filter(Boolean)
  const {file,query}=flags
  const d=ForkMedic.normalize(flags.demo?forkDemo:flags.input?JSON.parse(readFileSync(flags.input,'utf8').replace(/^\uFEFF/,'')):
    flags.local?await local({cwd:flags.local,base:flags.base||'HEAD',refs:split(flags.refs),reference:flags.reference,query,file}):
    await MedicScan({target:pos[0],forks:split(flags.forks),limit:Number(flags.limit||12),budget:Number(flags.budget||40),sort:flags.sort,
      token:process.env.GH_TOKEN||process.env.GITHUB_TOKEN,file,query}))
  console.log(MedicReport.markdown(d))
  if(flags.out){
    mkdirSync(flags.out,{recursive:true})
    for(const [name,contents] of Object.entries({'report.md':MedicReport.markdown(d),'report.html':MedicReport.html(d),'snapshot.json':JSON.stringify(d,null,2)}))writeFileSync(join(flags.out,name),contents)
  }
  if(d.partial)process.exitCode=2
}
main(process.argv.slice(2)).catch(e=>{console.error('ForkMedic:',e.message);process.exitCode=2})
