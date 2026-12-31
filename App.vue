<script setup lang="ts">
import NdcPicker from "./NdcPicker.vue"
import {ref,computed} from 'vue'
import {clean,isbn13,parse,legacy,library,type Hit} from './isbn'
const notice=ref(''),loading=ref(false),keyword=ref(''),hits=ref<Hit[]>([]),page=ref(1),total=ref(0),source=ref('')
let seq=0
let reversed=false
const compact=(text:string)=>text.normalize('NFKC').replace(/[\s、,・,=＝.．]/g,'').toLowerCase()
function andMatch(h:Hit,words:string[],reverse:boolean){
 const parts=reverse?[...words].reverse():words
 const title=compact(h.title+' '+(h.publisher.split(' ・ ')[1]||''))
 return parts.slice(0,-1).every(word=>title.includes(compact(word)))&&compact(h.author).includes(compact(parts.at(-1)!))
}
function resetLookup(){
 seq++;notice.value='';loading.value=false;hits.value=[];page.value=1;total.value=0
}
async function request(url:string){
 const res=await fetch(url,{signal:AbortSignal.timeout(33000)})
 const data=await res.json()
 if(!res.ok)throw Error(data)
 return data as string
}
async function lookup(n=1){
 if(loading.value)return
 const words=keyword.value.trim().split(/\s+/)
 const q=words.join(' ')
 if(n===1)reversed=false
 resetLookup()
 if(!q){notice.value='ISBN・タイトル・著者名のいずれかを入力してください。';return}
 const key=isbn13(q)
 const token=++seq
 loading.value=true
 const multi=!key&&words.length>1
 const searchUrl=(reverse:boolean)=>'/api/search?'+new URLSearchParams({q,page:String(n),reverse:reverse?'1':'0'})
 const attempts=key?[
  ['国立国会図書館サーチ','/api/isbn?isbn='+key],
  ['Open Library','/api/isbn?source=ol&isbn='+key],
  ...(legacy(key)?[['国立国会図書館サーチ（ISBN-10）','/api/isbn?isbn='+legacy(key)]]:[])
 ]:[['国立国会図書館サーチ',searchUrl(reversed)]]
 if(multi&&n===1)attempts.push(['著者・タイトルの順で再検索',searchUrl(true)])
 const failures:string[]=[]
 try{
  for(const [name,url] of attempts){
   if(seq!==token)return
   notice.value=name+'で検索中…'
   try{
    const body=await request(url)
    if(seq!==token)return
    const ol=name==='Open Library'
    const book=ol?library(body,key):undefined
    if(!ol&&body.includes('<code>429</code>')){notice.value='国立国会図書館サーチが混雑しています。少し待って再検索してください。';return}
    const result=ol?{rows:book?[book]:[],total:1}:parse(body,key)
    if(multi){
     const reverse=url.endsWith('reverse=1')
     result.rows=result.rows.filter(h=>andMatch(h,words,reverse))
     if(result.rows.length||result.total>20){
      reversed=reverse
      page.value=n;total.value=result.total;hits.value=result.rows;source.value='国立国会図書館サーチ'
      notice.value='AND検索 ・ '+n+'ページ目の一致 '+hits.value.length+'件'+(reverse?'（著者 → タイトル）':'')+(hits.value.length?'　登録する本を選んでください。':'　別のページも確認してください。')
      return
     }
    }
    if(!result.rows.length){failures.push(name+'：該当なし');continue}
    if(!key){
     const rank=(h:Hit)=>Number(compact(h.title+' '+h.author).includes(compact(q)))*4+Number(!!h.isbn)*2+Number(!!h.ndc)
     result.rows.sort((a,b)=>rank(b)-rank(a))
    }
    hits.value=result.rows;source.value=name;page.value=n;total.value=key?0:result.total
    notice.value=name+' ・ '+(total.value?total.value.toLocaleString()+'件中 '+n+'ページ目':hits.value.length+'件')+'　登録する本を選んでください。'
    return
   }catch(e){
    if(multi){if(seq===token)notice.value=e instanceof Error&&e.message.startsWith('混雑')?e.message:'検索できませんでした。少し待って再検索してください。';return}
    failures.push(name+'：'+(e instanceof Error&&/^(HTTP |時間切れ|通信エラー)/.test(e.message)?e.message:'通信または読み取りエラー'))}
  }
  if(seq===token)notice.value=failures.join(' ／ ')+'。検索語を変えるか手入力してください。'
 }finally{if(seq===token)loading.value=false}
}
async function chooseHit(hit:Hit){
 const b=draft.value
 const fields=['title','author','isbn','date','ndc'] as const
 if(fields.some(k=>b[k]&&b[k]!==hit[k])&&!confirm('書誌情報を選択した本の内容に置き換えますか？ 取得できない項目は空欄になります。評価・所蔵・メモは残ります。'))return
 const token=++seq
 if(b.author!==hit.author||!b.authorKana)b.authorKana=hit.authorKana
 for(const k of fields)b[k]=hit[k]
 b.asin=hit.asin
 hits.value=[];total.value=0;page.value=1
 if(!b.asin&&hit.isbn&&source.value!=='Open Library'){
  loading.value=true;notice.value='書誌情報を反映しました。Open Libraryで同じISBNのASINを確認中…'
  try{
   const body=await request('/api/isbn?source=ol&isbn='+hit.isbn)
   if(seq===token&&b.isbn===hit.isbn)b.asin=library(body,hit.isbn)?.asin||''
  }catch{ /* Keep the selected record even if enrichment is unavailable. */ }
  finally{if(seq===token)loading.value=false}
 }
 if(seq===token)notice.value=source.value+'の書誌情報を反映しました。'+(b.asin?'':'ASINは確認できませんでした。')
}
const blank=()=>({id:'',title:'',author:'',authorKana:'',isbn:'',asin:'',date:'',ndc:'',memo:'',rating:0,ebook:true,paper:false,loan:false,isRead:false})
type Book=ReturnType<typeof blank>
const books=ref<Book[]>([]), draft=ref(blank()), selected=ref<Book>(), modal=ref<HTMLDialogElement>(),editing=ref(false),error=ref(''),query=ref(''),group=ref(''),busy=ref(false)
import Shelf from './Shelf.vue'
import {caption} from './ndc'
async function api(method='GET',book?:Book){
 const r=await fetch('/api/books',{method,headers:{'Content-Type':'application/json'},body:JSON.stringify(book)})
 const data=await r.json()
 if(!r.ok)throw Error(data)
 return data
}
api().then(data=>books.value=data).catch(()=>error.value='蔵書を読み込めません。サーバーを確認してください。')
function open(book?:Book){
 keyword.value='';resetLookup();error.value='';selected.value=book;draft.value=book?{...blank(),...book}:blank();editing.value=!book;modal.value?.showModal()
}
async function save(remove=false){
 if(busy.value||remove&&!confirm('「'+draft.value.title+'」を削除しますか？'))return
 busy.value=true
 try{
 const b={...draft.value}
 b.isbn=clean(b.isbn)
 const result=await api(remove?'DELETE':'POST',b)
 books.value=books.value.filter(item=>item.id!==b.id)
 if(!remove){books.value.unshift(result);group.value='';query.value=''}
 error.value='';modal.value?.close()
 }catch(e){error.value=e instanceof Error?e.message:'保存に失敗しました'}
 finally{busy.value=false}
}
</script>
<template>
<header><strong><i>▥</i> MyBookshelf</strong><button class="primary" @click="open()">＋ 本を登録</button></header>
<Shelf :books="books" :error="modal?.open?'':error" v-model:group="group" v-model:query="query" @select="open">
<template #empty><svg width="134" height="100" viewBox="0 0 134 100" aria-hidden="true"><rect x="14" y="25" width="23" height="65" rx="3" fill="#23685f"/><rect x="39" y="9" width="24" height="81" rx="3" fill="#dc9957"/><rect x="65" y="34" width="15" height="56" rx="2" fill="#82a697"/><g transform="rotate(-16 106 90)"><rect x="102" y="19" width="21" height="71" rx="3" fill="#344e60"/><path d="M106 28h13m-13 5h13" stroke="white"/></g><path stroke="#fff" stroke-width="2" d="M19 35h13M45 19h12M45 78h12M69 72h7"/><path d="M4 91h126" stroke="#af9370" stroke-width="3"/></svg>
<h2>最初の一冊を本棚へ</h2>タイトルだけで登録できます。<br>著者や分類、読書メモは後から追加できます。<br><button class="primary" @click="open()">＋ 最初の本を登録</button>
</template>
</Shelf>
<dialog ref="modal" @close="resetLookup();error=''">
<form v-if="editing" @submit.prevent="save()">
<h2>{{draft.id?'書籍を編集':'本を登録'}}</h2>
<label for="keyword">キーワード検索</label>
<div class="searchbar"><input id="keyword" autofocus maxlength="160" v-model="keyword" @input="resetLookup" @keydown.enter.prevent="!$event.isComposing && lookup()" placeholder="ISBN・タイトル・著者名の一部"><button type="button" class="primary" :disabled="loading" @click="lookup()">{{loading?'検索中':'検索'}}</button></div>
<div role="status">{{notice||'例「坊っちゃん 夏目」　タイトルと著者をスペースで区切るとAND検索します。'}}</div>
<div v-if="hits.length" class="results" :key="page">
<button type="button" v-for="(h,i) in hits" :key="i" @click="chooseHit(h)">
<b>{{h.title}}</b><br>{{h.author}}<br>{{[h.publisher,h.date,h.isbn?'ISBN '+h.isbn:'',h.ndc?'NDC '+h.ndc:''].filter(Boolean).join(' ・ ')}}
</button>
</div>
<div v-if="page>1||total>20" class="pages"><button type="button" v-if="page>1" @click="lookup(page-1)">‹ 前のページ</button><button type="button" v-if="total>page*20&&page<100" @click="lookup(page+1)">次のページ ›</button></div>
<label>タイトル（必須）<input required v-model.trim="draft.title"></label>
<label>著者<input v-model.trim="draft.author" @input="draft.authorKana=''"></label>
<label>著者の読み仮名（公開・並べ替え用）<input v-model.trim="draft.authorKana" placeholder="例　いとうまさよし（共著は筆頭著者）"></label>
<label>ISBN<input v-model.trim="draft.isbn" @input="draft.asin='';resetLookup()" placeholder="任意"></label>
<div v-if="draft.asin">ASIN　{{draft.asin}}</div>
<div class="pair">

<label>出版日<input v-model.trim="draft.date" placeholder="例 2009/01/16"></label>
  <NdcPicker v-model="draft.ndc" />
</div>
<label><input type="checkbox" v-model="draft.ebook"> 電子版</label>　
<label><input type="checkbox" v-model="draft.paper"> 紙の本</label>　
<label><input type="checkbox" v-model="draft.loan"> 図書館貸出</label>
<div role="radiogroup" aria-label="読書状況">読書状況　
<label><input type="radio" name="reading" v-model="draft.isRead" :value="false"> 積読</label>　
<label><input type="radio" name="reading" v-model="draft.isRead" :value="true"> 読了</label>
</div>
<p>登録した本は読書状況も含めて公開されます。読書メモは自宅版だけに表示されます。</p>
<div>評価 <button type="button" class="star" v-for="n in 5" :key="n" @click="draft.rating=draft.rating===n?0:n">{{n<=draft.rating?'★':'☆'}}</button></div>
<label>読書メモ<textarea rows="3" v-model="draft.memo"></textarea></label>
<p v-if="error">{{error}}</p>
<footer><button type="button" v-if="draft.id" class="danger" @click="save(true)">削除</button><button type="button" @click="selected?editing=false:modal?.close()">キャンセル</button><button class="primary" :disabled="busy||loading">保存</button></footer>
</form>
<article v-else-if="selected">
<small>{{selected.isRead ? "読了" : "積読"}}　{{caption(selected.ndc)}}　{{selected.ebook?'電子版 ':''}}{{selected.paper?'紙の本 ':''}}{{selected.loan?'図書館貸出':''}}</small>
<h2>{{selected.title}}</h2>{{selected.author}}　{{selected.date}}
<div class="star">{{'★'.repeat(selected.rating)}}</div>
ISBN　{{selected.isbn||'—'}}<div v-if="selected.asin">ASIN　{{selected.asin}}</div>
<pre>{{selected.memo||'メモはありません'}}</pre>
<footer><button @click="modal?.close()">閉じる</button><button class="primary" @click="editing=true">編集</button></footer>
</article>
</dialog>
</template>
