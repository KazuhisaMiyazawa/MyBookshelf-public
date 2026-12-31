export const clean=(s:string)=>s.normalize('NFKC').replace(/[\s‐‑−ー-]/g,'').toUpperCase()
export function isbn13(value:string){
 const s=clean(value)
 if(/^\d{9}[\dX]$/.test(s)&&[...s].reduce((a,c,i)=>a+(10-i)*(c==='X'?10:+c),0)%11===0){
 const base='978'+s.slice(0,9)
 return base+digit(base)
 }
 return /^97[89]\d{10}$/.test(s)&&digit(s.slice(0,12))===+s[12]?s:''
}
function digit(s:string){return (10-[...s].reduce((a,c,i)=>a+Number(c)*(i%2?3:1),0)%10)%10}
export type Hit={title:string,author:string,authorKana:string,date:string,ndc:string,isbn:string,asin:string,publisher:string}
function asinOf(values:string[]){
 const ids=[...new Set(values.map(v=>v.trim().toUpperCase()).filter(v=>/^[A-Z0-9]{10}$/.test(v)))]
 return ids.length===1?ids[0]:''
}
export function parse(xml:string,key:string){
 const doc=new DOMParser().parseFromString(xml,'application/xml')
 if(!doc.querySelector('channel'))throw Error()
 const rows=Array.from(doc.getElementsByTagName('item')).flatMap(item=>{
 const tags=(name:string)=>Array.from(item.getElementsByTagName(name))
 const first=(name:string)=>tags(name)[0]?.textContent?.trim()||''
 const ids=(type:RegExp)=>tags('dc:identifier').filter(e=>type.test(e.getAttribute('xsi:type')||'')).map(e=>e.textContent||'')
 const numbers=ids(/:ISBN(10|13)?$/i).map(isbn13).filter(Boolean)
 if(key&&!numbers.includes(key))return []
 const isbn=key||numbers[0]||''
 const asin=asinOf(ids(/:ASIN$/i))
 const publisher=[first('dc:publisher'),first('dcndl:seriesTitle')].filter(Boolean).join(' ・ ')
 const ndc=tags('dc:subject').filter(e=>/:NDC(10|9|8)?$/.test(e.getAttribute('xsi:type')||'')).map(e=>e.textContent?.trim()).find(v=>v&&/^\d{1,3}(\.\d+)?$/.test(v))||''
 const title=[first('dc:title')||first('title'),first('dcndl:volume')].filter(Boolean).join(' ')
 const author=first('description').match(/責任表示：([^<]+)/)?.[1]||tags('dc:creator').map(e=>e.textContent).join('、')||first('author')
 const creators=tags('dc:creator')
 const readings=tags('dcndl:creatorTranscription')
 const norm=(s:string)=>s.normalize('NFKC').replace(/,\s*(?:pub\.\s*)?\d{4}.*$/,'').replace(/[\s,、]/g,'')
 const name=norm(creators[0]?.textContent||'')
 const reading=readings.length===creators.length?norm(first('dcndl:creatorTranscription')):''
 const authorKana=name&&norm(author).startsWith(name)&&/^[ぁ-ゖァ-ヺー・]+$/.test(reading)?reading:''
 return title?[{title,author,authorKana,isbn,asin,publisher,date:first('dcterms:issued')||first('dc:date'),ndc}]:[]
 })
 if(key)rows.sort((a,b)=>Object.values(b).filter(Boolean).length-Object.values(a).filter(Boolean).length||b.title.length-a.title.length)
 const total=Number(doc.getElementsByTagName('openSearch:totalResults')[0]?.textContent||0)
 return {rows,total}
}

export function legacy(key:string){
 if(!key.startsWith('978'))return ''
 const base=key.slice(3,12)
 const check=(11-[...base].reduce((sum,n,i)=>sum+(10-i)*Number(n),0)%11)%11
 return base+(check===10?'X':String(check))
}
export function library(body:string,key:string):Hit|undefined{
 const response=JSON.parse(body)
 const book=response['ISBN:'+key]
 if(!book)return
 const ids=[...(book.identifiers?.isbn_13||[]),...(book.identifiers?.isbn_10||[])]
 if(ids.length&&!ids.some((id:string)=>isbn13(id)===key))return
 const title=book.title?.trim()
 if(!title)return
 const author=(book.authors||[]).map((a:{name:string})=>a.name).filter(Boolean).join('、')
 const asin=asinOf(['amazon','asin','amazon_jp'].flatMap(k=>book.identifiers?.[k]||[]))
 return {isbn:key,asin,publisher:book.publishers?.[0]?.name||'',title:[title,book.subtitle].filter(Boolean).join('　'),author,authorKana:'',date:book.publish_date||'',ndc:''}
}
