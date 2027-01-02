import React,{useEffect,useState} from 'react';
import {getSupabase} from '../lib/supabase';
import {Newspaper,Plus,Trash2,Save} from 'lucide-react';
const inp="w-full rounded-xl bg-zinc-950 border border-zinc-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-emerald-500/60";
export const NewsManagement:React.FC=()=>{
 const [rows,setRows]=useState<any[]>([]);const [notice,setNotice]=useState<string|null>(null);
 const [f,setF]=useState({title:'',category:'Igreja',summary:'',content:'',image:'',evergreen:false});
 const load=async()=>{const {data}=await getSupabase()!.from('church_news').select('*').order('date',{ascending:false});setRows(data||[]);};
 useEffect(()=>{load();},[]);
 const save=async()=>{const sb=getSupabase()!;const {error}=await sb.from('church_news').insert({id:crypto.randomUUID(),title:f.title,category:f.category,badge:f.category,summary:f.summary,content:f.content,image:f.image||null,date:new Date().toISOString().slice(0,10),evergreen:f.evergreen,featured:true});
  setNotice(error?error.message:'Notícia publicada no site!');if(!error){setF({title:'',category:'Igreja',summary:'',content:'',image:'',evergreen:false});load();}};
 const upload=async(file:File)=>{const sb=getSupabase()!;const path=`noticia-${Date.now()}.${file.name.split('.').pop()}`;
  const up=await sb.storage.from('site-media').upload(path,file);
  if(up.error){setNotice(up.error.message);return;}
  setF({...f,image:sb.storage.from('site-media').getPublicUrl(path).data.publicUrl});};
 return <div className="space-y-4">
  <div className="rounded-3xl bg-zinc-900 border border-emerald-900/60 p-5 space-y-3">
   <h2 className="text-xl font-black text-white flex gap-2"><Newspaper className="w-5 h-5 text-emerald-400"/>Notícias do site</h2>
   <p className="text-sm text-zinc-400">Publique aqui e aparece na seção Notícias da página inicial. Notícia comum fica 30 dias; marque permanente pra não sair.</p>
   <input className={inp} placeholder="Título" value={f.title} onChange={e=>setF({...f,title:e.target.value})}/>
   <input className={inp} placeholder="Categoria (ex.: Culto, Células, Juventude)" value={f.category} onChange={e=>setF({...f,category:e.target.value})}/>
   <textarea className={inp} placeholder="Resumo curto" value={f.summary} onChange={e=>setF({...f,summary:e.target.value})}/>
   <textarea className={inp} rows={6} placeholder="Texto completo (pode usar emojis ✨🙏)" value={f.content} onChange={e=>setF({...f,content:e.target.value})}/>
   <label className="block text-xs font-bold text-zinc-400">Foto de capa (16:9)</label>
   {f.image&&<img src={f.image} className="w-full aspect-video object-cover rounded-2xl"/>}
   <input type="file" accept="image/*" className="text-sm text-zinc-300" onChange={e=>e.target.files?.[0]&&upload(e.target.files[0])}/>
   <label className="flex gap-2 text-sm text-zinc-300"><input type="checkbox" checked={f.evergreen} onChange={e=>setF({...f,evergreen:e.target.checked})}/>Permanente (não sai depois de 30 dias)</label>
   <button disabled={!f.title.trim()} onClick={save} className="px-4 py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-bold disabled:opacity-40 cursor-pointer flex gap-2"><Save className="w-4 h-4"/>Publicar notícia</button>
   {notice&&<p className="text-sm text-emerald-300">{notice}</p>}
  </div>
  {rows.map(r=><div key={r.id} className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 flex gap-3 justify-between">
   <div className="flex gap-3">{r.image&&<img src={r.image} className="w-16 h-16 rounded-xl object-cover"/>}
   <div><p className="text-sm font-bold text-white">{r.title}</p><p className="text-xs text-zinc-500">{r.date} · {r.category}{r.evergreen?' · permanente':''}</p></div></div>
   <button onClick={async()=>{await getSupabase()!.from('church_news').delete().eq('id',r.id);load();}} className="text-red-400 cursor-pointer"><Trash2 className="w-4 h-4"/></button>
  </div>)}
  {!rows.length&&<p className="text-sm text-zinc-500">Nenhuma notícia publicada ainda — o site mostra os textos fixos de reserva.</p>}
 </div>;};
