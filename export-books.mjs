import { DatabaseSync } from 'node:sqlite'
import { fileURLToPath } from 'node:url'
const db = new DatabaseSync(process.env.DB_FILE || fileURLToPath(new URL('books.sqlite', import.meta.url)), {readOnly:true})
const rows = db.prepare('SELECT data FROM books ORDER BY rowid').all()
db.close()
// Explicitly project only public scalar fields. Never serialize the original object.
const books = rows.map(({data})=>JSON.parse(data))
.map(b=>{
  const out={}
  for(const field of ['title','author','authorKana','isbn','asin','date','ndc']){
    const v=b[field]??''
    if(typeof v!=='string') throw Error('Invalid '+field)
    out[field]=v
  }
  if(!out.title || !Number.isInteger(b.rating)|| b.rating<0 || b.rating>5)throw Error('Invalid book')
  out.rating=b.rating
  for(const field of ['ebook','paper','loan']){
    if(typeof b[field]!=='boolean')throw Error('Invalid '+field)
    out[field]=b[field]
  }
  out.isRead=b.isRead===true
  return out
})
// Prefix separators so appending a book leaves all existing lines intact.
const lines=books.map((book,i)=>(i===0?'  ':', ')+JSON.stringify(book))
process.stdout.write(['[',...lines,']'].join('\n')+'\n')
