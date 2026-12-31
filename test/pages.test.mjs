import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {spawnSync} from 'node:child_process'

test('Pages用データにメモや管理用フィールドが混入した場合は停止する',t=>{
  const cwd=mkdtempSync(join(tmpdir(),'pages-test-'))
  t.after(()=>rmSync(cwd,{recursive:true,force:true}))
  mkdirSync(join(cwd,'dist-public'))
  const book={title:'テスト',author:'',authorKana:'',isbn:'',asin:'',date:'',ndc:'',rating:0,ebook:true,paper:false,loan:false,isRead:false}
  function run(row){
    writeFileSync(join(cwd,'books.json'),JSON.stringify([row]))
    return spawnSync(process.execPath,[fileURLToPath(new URL('../prepare-pages.mjs',import.meta.url))],{cwd}).status
  }
  assert.equal(run(book),0)
  for(const extra of [{memo:'秘密'},{isPublic:false},{id:'test'},{rating:6},{authorKana:42},{isRead:'true'}])
    assert.equal(run({...book,...extra}),1)
  assert.deepEqual(JSON.parse(readFileSync(join(cwd,'dist-public/books.json'),'utf8')),[book])
})
