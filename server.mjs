import {networkInterfaces} from 'node:os'
import {BlockList} from 'node:net'
import {createServer} from 'node:http'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import {randomUUID} from 'node:crypto'
import {fileURLToPath} from 'node:url'
const db=new DatabaseSync(process.env.DB_FILE||fileURLToPath(new URL('./books.sqlite',import.meta.url)))
db.exec("CREATE TABLE IF NOT EXISTS books(id TEXT PRIMARY KEY, data TEXT NOT NULL); CREATE UNIQUE INDEX IF NOT EXISTS isbn ON books(NULLIF(json_extract(data,'$.isbn'),''))")
const port=Number(process.env.PORT||4173)
// Local by default. Set BOOKSHELF_LAN only on a trusted network.
const iface=process.env.BOOKSHELF_LAN
const hosts=new Set(['localhost:'+port,'127.0.0.1:'+port])
const addresses=['127.0.0.1']
const allowed=new BlockList()
if(iface){
 const interfaces=networkInterfaces()[iface]||[]
 const v4=interfaces.find(a=>a.family==='IPv4'&&!a.internal&&/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(a.address))
 if(!v4?.cidr)throw Error('Private LAN unavailable')
 const prefix=Number(v4.cidr.split('/')[1])
 if(prefix<8)throw Error('Invalid LAN network')
 allowed.addSubnet(v4.address,prefix,'ipv4')
 allowed.addSubnet('fe80::',10,'ipv6')
 addresses[0]=v4.address
 const link=interfaces.find(a=>a.family==='IPv6'&&/^fe[89ab]/i.test(a.address))
 if(link)addresses.push(link.address.split('%')[0]+'%'+iface)
 hosts.clear()
 if(process.env.BOOKSHELF_HOST)hosts.add(process.env.BOOKSHELF_HOST+':'+port)
 hosts.add(v4.address+':'+port)
}
async function handler(req,res){
 const send=(status,value)=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(value))}
 try{
 res.setHeader('X-Frame-Options','DENY')
 const client=req.socket.remoteAddress.split('%')[0]
 if(iface&&!allowed.check(client,req.socket.remoteFamily==='IPv6'?'ipv6':'ipv4'))return send(403,'LAN only')
 if(!hosts.has(req.headers.host))return send(403,'アクセスできません')
 const path=req.url.split('?')[0]
 if(path==='/api/isbn'||path==='/api/search'){
 const params=new URL(req.url,'http://localhost').searchParams
 const q=params.get('q')?.trim()||''
 const page=Number(params.get('page')||1)
 const search=path==='/api/search'
 if(search&&(!q||q.length>160||!Number.isInteger(page)||page<1||page>100))return send(400,'検索条件を確認してください')
 const isbn=params.get('isbn')||''
 const ol=params.get('source')==='ol'
 if(req.method!=='GET'||!search&&!(/^(97[89]\d{10}|\d{9}[\dX])$/.test(isbn)))return send(400,'ISBNが不正です')
 const words=q.split(/\s+/)
 if(params.get('reverse')==='1')words.reverse()
 const filters=words.length>1?{title:words.slice(0,-1).join(' '),creator:words.at(-1)}:{any:q}
 const url=search?'https://ndlsearch.ndl.go.jp/api/opensearch?'+new URLSearchParams({...filters,cnt:'20',idx:String((page-1)*20+1)})
 :ol?'https://openlibrary.org/api/books?bibkeys=ISBN:'+isbn+'&format=json&jscmd=data'
 :'https://ndlsearch.ndl.go.jp/api/opensearch?isbn='+isbn+'&cnt=2'
 try{
 const r=await fetch(url,{signal:AbortSignal.timeout(search?24000:ol?8000:isbn.length===10?30000:15000)})
 if(r.status===429)return send(429,'混雑中です。少し待って再検索してください')
 if(!r.ok)return send(502,'HTTP '+r.status)
 return send(200,await r.text())
 }catch(e){
 return send(502,e.name==='TimeoutError'?'時間切れ':'通信エラー')
 }
 }
 if(path==='/api/books'){
 if(req.method==='GET')return send(200,db.prepare('SELECT data FROM books ORDER BY rowid DESC').all().map(r=>{
   const book=JSON.parse(r.data)
   delete book.isPublic
   return book
 }))
 if(req.headers.origin!=='http://'+req.headers.host||req.headers['content-type']!=='application/json')return send(403,'接続元を確認してください')
 let body=''
 req.setEncoding('utf8')
 for await(const part of req){body+=part;if(body.length>100000)return send(413,'入力が長すぎます')}
 const b=JSON.parse(body)
 if(req.method==='DELETE')return send(200,db.prepare('DELETE FROM books WHERE id=?').run(b.id).changes)
 if(req.method!=='POST'||!['title','author','date','isbn','ndc','memo'].every(k=>typeof b[k]==='string')||!b.title.trim()||!/^([0-9]{1,3}(\.[0-9]+)?)?$/.test(b.ndc))return send(400,'タイトルと分類番号を確認してください')
 delete b.isPublic
 if(b.id){
 if(!db.prepare('UPDATE books SET data=? WHERE id=?').run(JSON.stringify(b),b.id).changes)return send(404,'本が見つかりません')
 }else{b.id=randomUUID();db.prepare('INSERT INTO books VALUES(?,?)').run(b.id,JSON.stringify(b))}
 return send(200,b)
 }
 if(path!=='/'&&!/^\/assets\/[\w.-]+\.(js|css)$/.test(path))return send(404,'Not found')
 const data=readFileSync(new URL('./dist'+(path==='/'?'/index.html':path),import.meta.url))
 res.writeHead(200,{'Content-Type':path==='/'?'text/html; charset=utf-8':path.endsWith('js')?'text/javascript':'text/css'})
 res.end(data)
 }catch(e){send(400,e.message.includes('UNIQUE')?'同じISBNの本が登録されています':'処理できませんでした。入力内容と保存先を確認してください')}
}
for(const address of addresses){
 createServer(handler).listen({port,host:address,ipv6Only:address.includes(':')},()=>console.log('MyBookshelf',address,port))
}
