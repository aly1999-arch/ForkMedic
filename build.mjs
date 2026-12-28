import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
const read=file=>readFileSync(file,'utf8')
mkdirSync('reports',{recursive:true})
const page=read('index.html').replace('<link rel="stylesheet" href="style.css">',()=>'<style>'+read('style.css')+'</style>')
  .replace(/<script src="([\w.-]+)"><\/script>/g,(_,file)=>'<script>'+read(file)+'</script>')
  .replace('href="README.md"','href="https://github.com/aly1999-arch/ForkMedic#readme"')
writeFileSync('reports/ForkMedic.html',page)
