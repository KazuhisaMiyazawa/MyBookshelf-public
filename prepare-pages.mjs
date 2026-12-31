import {readFileSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'

const source=readFileSync('books.json','utf8')
const books=JSON.parse(source)
const strings=['title','author','authorKana','isbn','asin','date','ndc']
const flags=['ebook','paper','loan','isRead']
const keys=[...strings,...flags,'rating'].sort()
assert(Array.isArray(books))
for(const b of books){
  assert.deepEqual(Object.keys(b).sort(),keys,'Unexpected public fields')
  assert(strings.every(k=>typeof b[k]==='string') && b.title.trim())
  assert(flags.every(k=>typeof b[k]==='boolean'))
  assert(Number.isInteger(b.rating) && b.rating>=0 && b.rating<=5)
}
writeFileSync('dist-public/books.json',source)
