<script setup lang="ts">
import {computed,ref,nextTick} from 'vue'
import {caption,label} from './ndc'
import data from './ndc9.json'

const value=defineModel<string>({required:true})
const dialog=ref<HTMLDialogElement>()
const list=ref<HTMLElement>()
const parent=ref('')
const query=ref('')
const codes=Object.keys(data).sort()
const children=new Map<string,string[]>()
const parents=new Map<string,string>()
for(const code of codes){
  let key=code.slice(0,-1).replace(/\.$/,'')
  while(key&&!Object.hasOwn(data,key))key=key.slice(0,-1)
  parents.set(code,key)
  if(!children.has(key))children.set(key,[])
  children.get(key)!.push(code)
}
const terms=computed(()=>query.value.normalize('NFKC').trim().toLowerCase())
const options=computed(()=>terms.value
  ? codes.filter(code=>code.startsWith(terms.value)||label(code).normalize('NFKC').toLowerCase().includes(terms.value))
  : children.get(parent.value)||[])
function go(code:string){
  query.value=''
  parent.value=code
  nextTick(()=>list.value?.scrollTo(0,0))
}
function openPicker(){
  go(parents.get(value.value)||'')
  dialog.value?.showModal()
}
function select(code:string){
  value.value=code
  dialog.value?.close()
}
</script>
<template>
<div class="field">
 <label for="ndc-select">分類（NDC）</label>
 <button id="ndc-select" type="button" aria-haspopup="dialog" @click="openPicker">
   {{value?caption(value):'未分類'}} <strong>{{value?'変更':'選択'}}</strong>
 </button>
</div>
<Teleport to="body">
 <dialog ref="dialog" class="picker" aria-labelledby="pick-title">
  <div class="line"><h2 id="pick-title">分類を選択</h2><button type="button" autofocus @click="dialog?.close()">キャンセル</button></div>
  <input type="search" v-model="query" aria-label="分類を絞り込む" placeholder="番号・名称で絞り込み（例：構造力学）" @input="list?.scrollTo(0,0)">
  <div class="line" v-if="parent&&!terms">
   <button type="button" @click="go(parents.get(parent)||'')">‹ 上へ</button>
   <button type="button" @click="go('')">大分類に戻る</button>
  </div>
  <button v-if="parent&&!terms" type="button" class="current" @click="select(parent)">{{caption(parent)}} を選択</button>
  <div class="help">{{terms?'検索結果 '+options.length+'件':parent?'下位分類':'大分類'}}　› で下位分類を表示</div>
  <div class="choices" ref="list">
   <div class="line entry" v-for="code in options.slice(0,100)" :key="code">
    <button type="button" class="choice" :class="{active:value===code}" :data-code="code" @click="children.has(code)&&!terms?go(code):select(code)">
      <code>{{code}}</code><div>{{label(code)}}</div>
      <b v-if="children.has(code)&&!terms">›</b>
    </button>
    <button type="button" v-if="children.has(code)&&terms" :aria-label="code+' の下位分類'" @click="go(code)">›</button>
   </div>
   <div v-if="!options.length">該当する分類はありません。</div>
   <div v-if="options.length>100">先頭100件を表示しています。検索語を追加してください。</div>
  </div>
  <button type="button" class="clear" @click="select('')">未分類にする</button>
 </dialog>
</Teleport>
</template>
<style scoped>
.field{min-width:0}
#ndc-select,.line,.choice{display:flex;align-items:center;justify-content:space-between;gap:8px}
#ndc-select{width:100%;background:white;border:1px solid #d6dfda;text-align:left;margin:3px 0 14px;overflow-wrap:anywhere}
#ndc-select strong{font:600 13px system-ui;white-space:nowrap;color:#146457}
.picker[open]{display:flex;flex-direction:column;max-height:85vh;max-height:85dvh;padding:16px}
.picker h2{font-size:19px;margin:0}
.picker button{font-size:14px;min-height:42px;padding:7px 10px;color:#146457}
.picker input{font-size:16px;margin:8px 0;flex:none}
.picker .current{background:#146457;color:white;flex:none}
.help{font-size:12px;color:#586861;padding:7px 0}
.choices{overflow-y:auto;overscroll-behavior:contain;min-height:76px}
.entry,.clear{border-top:1px solid #e0e9e4}
.picker .choice{flex:1;text-align:left;justify-content:flex-start;color:#213c38;min-height:44px}
.choice b{margin-left:auto;font-size:20px;color:#146457}
.choice code{min-width:4ch}
@media(max-width:600px){.field{grid-column:1/-1}}
</style>
