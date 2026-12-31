<script setup lang="ts">
import {ref} from 'vue'
import Shelf from './Shelf.vue'
import type {ShelfBook} from './shelf'
import {caption} from './ndc'
const books=ref<ShelfBook[]>([]), selected=ref<ShelfBook>(), modal=ref<HTMLDialogElement>()
const error=ref(''), loading=ref(true)
fetch('./books.json',{cache:'no-store'}).then(async response=>{
 if(!response.ok)throw Error()
 const data:Omit<ShelfBook,'id'>[]=await response.json()
 books.value=data.map((book,i)=>({...book,id:String(i)}))
}).catch(()=>error.value='蔵書を読み込めませんでした。再読み込みしてください。').finally(()=>loading.value=false)
function open(book:ShelfBook){selected.value=book;modal.value?.showModal()}
</script>
<template>
<header><strong><i>▥</i> MyBookshelf</strong><span>公開本棚</span></header>
<Shelf :books="books" :error="error" @select="open">
<template #empty>{{loading?'読み込み中…':error?'':'公開中の本はありません。'}}</template>
</Shelf>
<dialog ref="modal">
<article v-if="selected">
<small>{{selected.isRead ? "読了" : "積読"}}　{{caption(selected.ndc)}}</small>
<h2>{{selected.title}}</h2>
<div>{{selected.author}}　{{selected.date}}</div>
<div class="star" v-if="selected.rating">{{'★'.repeat(selected.rating)}}</div>
<div>{{selected.ebook?'電子版 ':''}}{{selected.paper?'紙の本 ':''}}{{selected.loan?'図書館貸出':''}}</div>
<div v-if="selected.isbn">ISBN　{{selected.isbn}}</div>
<div v-if="selected.asin">ASIN　{{selected.asin}}</div>
<footer><button class="primary" @click="modal?.close()">閉じる</button></footer>
</article>
</dialog>
</template>
