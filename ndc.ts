// Derived from JLA NDC9 (CC BY), see README.md.
import data from './ndc9.json'
export const names:Record<string,string>={
 ...data,
 // NDC10 additions (JLA revision list, class 0)
 '007.6079':'情報処理技術者試験'
}
export function caption(code:string){
 return code ? code+' '+label(code) : '未分類'
}
export function matches(code:string,key:string){
 if(key==='?')return !code
 if(key.startsWith('='))return code===key.slice(1)
 return code.startsWith(key)
}
export function label(key:string):string{
 if(!key)return 'すべての本'
 if(key==='?')return '未分類'
 if(key.startsWith('='))return label(key.slice(1))+'（この番号のみ）'
 if(names[key])return names[key]
 for(let parent=key.slice(0,-1);parent;parent=parent.slice(0,-1)){
  if(names[parent])return names[parent]+'（下位分類・名称未収録）'
 }
 return '分類番号を確認してください'
}
export const numberOf=(key:string)=>key==='?'?'':key.startsWith('=')?key.slice(1):key.padEnd(3,'0')
export function tree(books:{ndc:string}[]){
 const counts=new Map<string,number>()
 const children=new Map<string,Set<string>>()
 function add(parent:string,key:string){
  if(!children.has(parent))children.set(parent,new Set())
  children.get(parent)!.add(key)
 }
 function count(key:string){counts.set(key,(counts.get(key)||0)+1)}
 for(const key of Object.keys(names)){
  if(key.length<=2||/^(91|93)\d$|^933\.[4567]$/.test(key))add(key.slice(0,-1).replace(/\.$/,''),key)
 }
 add('','?')
 for(const {ndc} of books){
  if(!ndc){count('?');continue}
  let parent='',prefix=''
  for(const digit of ndc.replace('.','')){
   prefix+=(prefix.length===3&&ndc.includes('.')?'.':'')+digit
   const next=prefix
   if(!names[next]&&next!==ndc)continue
   add(parent,next);count(next);parent=next
  }
  count('='+ndc)
 }
 for(const key of children.keys())if(counts.has('='+key))add(key,'='+key)
 return {counts,children}
}
