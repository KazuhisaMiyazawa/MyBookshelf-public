<script setup lang="ts" generic="Book extends ShelfBook">
import {computed,ref,toRef} from 'vue'
import type {ShelfBook} from './shelf'
const props=defineProps<{books:Book[],error:string}>()
const books=toRef(props,'books')
const emit=defineEmits<{select:[book:Book]}>()
const query=defineModel<string>('query',{default:''})
const group=defineModel<string>('group',{default:''})
import {tree,label,caption,numberOf,matches as belongsTo} from './ndc'
const expanded=ref(new Set<string>())
const index=computed(()=>tree(books.value))
const rows=computed(()=>{
 const list:{key:string,depth:number,branch:boolean,count:number}[]=[]
 function visit(parent:string,depth:number){
  for(const key of [...(index.value.children.get(parent)||[])].sort()){
   const branch=index.value.children.has(key)
   list.push({key,depth,branch,count:index.value.counts.get(key)||0})
   if(branch&&expanded.value.has(key))visit(key,depth+1)
  }
 }
 visit('',0)
 return list
})
function choose(key:string,branch:boolean){
 group.value=key
 if(!branch)return
 if(expanded.value.has(key))expanded.value.delete(key)
 else expanded.value.add(key)
}
function belongs(b:Book,g:string){return belongsTo(b.ndc,g)}
const collator=new Intl.Collator('ja',{sensitivity:'accent',numeric:true})
function authorKey(book:Book){
 return (book.authorKana?.trim()||book.author).normalize('NFKC')
  .replace(/[\s,、・]/g,'').replace(/[ァ-ヶ]/g,c=>String.fromCharCode(c.charCodeAt(0)-96))
}
function compareBooks(a:Book,b:Book){
 // Decimal digits describe subdivisions, so 501.341 precedes 501.8.
 const left=a.ndc||'~',right=b.ndc||'~'
 if(left!==right)return left<right?-1:1
 const x=authorKey(a),y=authorKey(b)
 return Number(!x)-Number(!y)||collator.compare(x,y)||collator.compare(a.title,b.title)
}
const navOpen=ref(false)
const visible=computed(()=>{
 const search=query.value.trim().toLowerCase()
 return books.value.filter(b=>belongs(b,group.value)&&
  [b.title,b.author,b.isbn,b.asin,caption(b.ndc)].join(' ').toLowerCase().includes(search)
 ).sort(compareBooks)
})
const sectionCounts=computed(()=>{
 const counts=new Map<string,number>()
 for(const book of visible.value)counts.set(book.ndc,(counts.get(book.ndc)||0)+1)
 return counts
})
</script>
<template>
<main>
<button class="navToggle" :aria-expanded="navOpen" aria-controls="categories" @click="navOpen=!navOpen">分類から探す {{navOpen?'▴':'▾'}}</button>
<nav id="categories" :class="{expanded:navOpen}" aria-label="本棚の分類">
<button :class="{active:!group}" @click="group='';expanded.clear()">すべての本 <span>{{books.length}} 冊</span></button>
<small>日本十進分類法</small>
<button v-for="r in rows" :key="r.key" :data-ndc="r.key" :aria-expanded="r.branch?expanded.has(r.key):undefined"
 :class="{active:group===r.key,sub:r.depth}" :style="{paddingLeft:8+Math.min(r.depth,5)*14+'px'}" @click="choose(r.key,r.branch)">
<i aria-hidden="true">{{r.branch?(expanded.has(r.key)?'▾':'▸'):'·'}}</i>
<code>{{numberOf(r.key)}}</code><b>{{label(r.key)}}</b><span>{{r.count}} 冊</span></button>
</nav>
<section>
<h1>{{group?numberOf(group):''}} {{label(group)}} <em>{{visible.length}} 冊</em></h1>
<input type="search" v-model="query" placeholder="タイトル・著者・ISBN・分類で検索">
<p v-if="error">{{error}}</p>
<div class="empty" v-if="!books.length">
<slot name="empty">公開中の本はありません。</slot></div>
<div class="empty" v-else-if="!visible.length">該当する本はありません。</div>
<div v-else class="shelf">
<div class="columns headings"><span>タイトル</span><span>著者</span><span>出版日</span></div>
<template v-for="(b,i) in visible" :key="b.id">
<h2 v-if="i===0 || visible[i-1].ndc!==b.ndc" class="divider">{{caption(b.ndc)}}<span>{{sectionCounts.get(b.ndc)}}冊</span></h2>
<button class="columns book" @click="emit('select',b)">
<span :class="{read:b.isRead}" :title="b.title">{{b.title}}</span>
<span :title="b.author">{{b.author||'—'}}</span>
<span :title="b.date">{{b.date||'—'}}</span>
</button>
</template>
</div>
</section>
</main>
<small class="credit">分類データ　<a href="https://www.jla.or.jp/committees/bunrui/ndc-data/" target="_blank" rel="noopener">日本図書館協会 NDC第9版</a>（CC BY・名称を抽出し表記を調整）・<a href="https://www.jla.or.jp/wp/wp-content/uploads/2025/06/NDC10_rev_list_0.pdf" target="_blank" rel="noopener">第10版追加項目（007.6079）</a></small>
</template>
<style>
*{box-sizing:border-box}body{margin:0;background:#f8f8f4;color:#213c38;font:15px/1.8 system-ui}header,footer,nav button{display:flex;align-items:center;justify-content:space-between;gap:12px}header{background:white;padding:16px 6%;border-bottom:1px solid #dde5df}strong{font: bold 24px Georgia}i{color:#207768;font-style:normal}button,input,textarea{font:inherit;color:inherit;border:0;border-radius:9px;padding:9px 14px}button{background:transparent;cursor:pointer}button:hover,.active{background:#dfede6}.primary{color:white;background:#146457;padding:10px 20px}.primary:hover{background:#084b42}main{display:grid;grid-template-columns:250px 1fr;gap:6%;max-width:1200px;margin:38px auto;padding:0 4%}small{display:block;letter-spacing:2px;margin:18px 12px 8px;color:#627872}nav button{width:100%;white-space:nowrap;font-size:14px}span{margin-left:auto;color:#5f766e}code{color:#82724f;font-size:13px}h1,h2{line-height:1.4}em{font:15px system-ui;color:#64776b}input:not([type=checkbox]):not([type=radio]),textarea{background:white;border:1px solid #d6dfda;width:100%;display:block;margin:3px 0 14px}.empty,dialog{background:white;border:1px solid #dde5df;border-radius:15px}.empty{text-align:center;padding:70px 10px;color:#60746e}.empty h2{color:#203d36}.empty button{margin-top:22px}section{min-width:0;overflow-wrap:anywhere}dialog{width:min(95%,540px);color:inherit;padding:24px;overflow-wrap:anywhere}dialog::backdrop{background:#142f2e66}dialog h2{margin-top:0}.pair{display:grid;grid-template-columns:1fr 1fr;gap:0 14px}.star{color:#b9771f;font-size:24px;padding:4px}p,.danger{color:#ac4332}.danger{margin-right:auto}footer{justify-content:flex-end}pre{white-space:pre-wrap;font:inherit;background:#f6f6ef;padding:16px}
@media(max-width:760px){main{display:block;margin:18px auto}nav{display:flex;overflow:auto}nav small{display:none}strong{font-size:19px}.primary{padding:9px 12px}.empty{padding:36px 8px}dialog{padding:16px}footer{gap:2px}footer button{padding:7px}}
main{grid-template-columns:324px minmax(0,1fr);gap:4%}
nav{max-height:calc(100vh - 145px);overflow:auto;position:sticky;top:18px;align-self:start}
nav button{gap:7px;padding:9px 10px;text-align:left}
nav button.sub{font-size:13px;padding-block:6px}
nav b{font-weight:500;white-space:normal;overflow-wrap:anywhere}
nav i{width:12px;text-align:center;flex:none}
nav span{font-size:13px;font-variant-numeric:tabular-nums}
nav .active b{font-weight:700}
nav code{overflow-wrap:anywhere;white-space:normal}
@media(max-width:850px){main{display:block;margin:18px auto}nav{display:block;position:static;max-height:38vh;border-bottom:1px solid #ddd}nav small{display:none}h1{font-size:22px}}
nav button{line-height:1.5;min-height:39px}
nav button code,nav button span{flex-shrink:0}

.credit{text-align:center;letter-spacing:0;margin:32px 12px;color:#586861}
.credit a,output{color:#146457}
output{display:block;font-size:13px;margin:-8px 0 12px}
.searchbar,.pages{display:flex;gap:8px;justify-content:space-between}
.searchbar input#keyword{margin:0;min-width:0}
.searchbar button{white-space:nowrap}
[role=status],.pages{font-size:13px;margin:6px 0 10px;color:#345c56}
.results{max-height:32vh;overflow:auto;border:1px solid #b6cfc6;border-radius:9px;margin-bottom:12px}
.results button{width:100%;text-align:left;font-size:13px;border-bottom:1px solid #ddd;border-radius:0;line-height:1.55}
.results b{font-size:15px;color:#146457}

.navToggle{display:none}
.shelf{border:1px solid #d8e2dd;border-radius:9px;overflow:hidden;background:white}
.columns{display:grid;grid-template-columns:minmax(0,1.8fr) minmax(0,1fr) 10ch;gap:12px;align-items:center;width:100%;text-align:left;padding:0 12px;font-size:14px;line-height:1.35;min-height:35px;border-radius:0;font-variant-numeric:tabular-nums}
.columns span{margin:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:inherit}
.columns span:last-child{text-align:right}
.headings{background:#244e47;color:white;font-weight:600}
.divider span{white-space:nowrap;color:inherit;font-variant-numeric:tabular-nums}
.divider{display:flex;align-items:center;gap:8px;margin:0;padding:6px 12px;background:#e2eee7;color:#20554a;font-size:13px}
.book{border-bottom:1px solid #edf0eb}
.book span:first-child{font-weight:550;color:#999999}
.book span:first-child.read{color:#000000}
input[type=radio]{accent-color:#146457}
.book:hover,.book:focus-visible{background:#eff7f3}
@media(max-width:850px){
 nav:not(.expanded){display:none}
 .navToggle{display:block;padding:4px 0;color:#146457;font-size:14px}
 main{margin:8px auto;padding:0 3%}
 h1{margin:6px 0 10px;font-size:19px}
 .columns{grid-template-columns:minmax(0,1.55fr) minmax(0,1fr) 6.2em;gap:6px;padding:0 7px;font-size:13px;min-height:34px}
 .columns span:last-child{font-size:12px}
 .divider{padding:5px 7px;font-size:12px}
}
</style>
