import {test} from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {execFileSync,spawn} from 'node:child_process'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {once} from 'node:events'
import {createServer} from 'node:net'
import {fileURLToPath} from 'node:url'

test('旧設定にかかわらず全冊を出力し、メモと内部IDは自宅版にのみ残す',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'shelf-test-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const socket=createServer().listen(0,'127.0.0.1')
  await once(socket,'listening')
  const port=socket.address().port
  socket.close()
  const origin='http://127.0.0.1:'+port
  const env={...process.env,DB_FILE:join(dir,'test.sqlite'),PORT:String(port),BOOKSHELF_LAN:''}
  const opts={env,cwd:fileURLToPath(new URL('../',import.meta.url))}
  const server=spawn(process.execPath,['server.mjs'],opts)
  t.after(async()=>{
    if(server.exitCode===null){const exit=once(server,'exit');server.kill();await exit}
  })
  await once(server.stdout,'data')
  const fields={title:'既存',author:'著者',authorKana:'ちょしゃ',isbn:'',asin:'',date:'',ndc:'007',rating:3,ebook:true,paper:false,loan:false,isRead:false}
  const book={...fields,memo:'秘密'}
  const db=new DatabaseSync(env.DB_FILE)
  const put=db.prepare('INSERT INTO books VALUES (?,?)')
  put.run('old',JSON.stringify({...book,id:'old',isRead:undefined,authorKana:undefined}))
  put.run('invalid',JSON.stringify({...book,id:'invalid',isPublic:'false'}))
  put.run('hidden',JSON.stringify({...book,id:'hidden',title:'旧非公開',isPublic:false}))
  put.run('shown',JSON.stringify({...book,id:'shown',title:'旧公開',isPublic:true}))
  db.close()
  const raw=()=>execFileSync(process.execPath,['export-books.mjs'],opts).toString()
  const output=()=>JSON.parse(raw())
  const all=async()=>await (await fetch(origin+'/api/books')).json()
  async function save(body,status=200){
    const r=await fetch(origin+'/api/books',{method:'POST',headers:{origin,'Content-Type':'application/json'},body:JSON.stringify(body)})
    assert.equal(r.status,status)
    return r.json()
  }
  const expected=[{...fields,authorKana:''},fields,{...fields,title:'旧非公開'},{...fields,title:'旧公開'}]
  assert.deepEqual(output(),expected)
  const lines=()=>raw().trimEnd().split('\n').slice(1,-1)
  const before=lines()
  assert.equal(before.length,expected.length)
  const added=await save({...book,title:'新規'})
  const appended=lines()
  assert.equal(appended.length,before.length+1)
  assert.deepEqual(appended.slice(0,-1),before)
  assert.ok(!('isPublic' in added))
  await save({...book,id:'hidden',title:'編集済',isPublic:false,isRead:true})
  assert.deepEqual(lines().flatMap((line,i)=>line===appended[i]?[]:[i]),[2])
  expected[2]={...fields,title:'編集済',isRead:true}
  assert.deepEqual(output(),[...expected,{...fields,title:'新規'}])
  const rows=await all()
  assert.equal(rows.find(b=>b.id==='hidden').isRead,true)
  await save({...book,id:'hidden',title:'編集済',isRead:false})
  assert.equal(output()[2].isRead,false)
  assert.equal(rows.length,5)
  assert.ok(rows.every(b=>b.memo==='秘密' && !('isPublic' in b)))
})
