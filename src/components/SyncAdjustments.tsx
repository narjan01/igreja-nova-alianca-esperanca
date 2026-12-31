import React,{useEffect,useState} from 'react';
import {getSupabase} from '../lib/supabase';
import {Download,Copy,CheckCircle2,Clock} from 'lucide-react';
export const SyncAdjustments:React.FC=()=>{
 const [rows,setRows]=useState<any[]>([]);const [notice,setNotice]=useState<string|null>(null);
 const load=async()=>{const sb=getSupabase();if(!sb)return;
  const {data}=await sb.from('cell_sync_queue').select('*,cells(name,network)').order('created_at',{ascending:false});
  setRows(data||[]);};
 useEffect(()=>{load();},[]);
 const pend=rows.filter(r=>r.status==='pendente');
 const exportData=()=>JSON.stringify({gerado_em:new Date().toISOString(),instrucao:'Aplicar manualmente na inChurch (API de celulas somente leitura)',ajustes:pend.map(r=>({id:r.id,celula:r.cells?.name,rede:r.cells?.network,tipo:r.kind,dados:r.payload,criado_por:r.created_by,criado_em:r.created_at}))},null,2);
 const download=()=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([exportData()],{type:'application/json'}));a.download='ajustes-inchurch-pendentes.json';a.click();};
 const mark=async(id:string)=>{await getSupabase()?.from('cell_sync_queue').update({status:'aplicado',synced_at:new Date().toISOString()}).eq('id',id);load();};
 return <div className="space-y-4">
  <div className="rounded-3xl bg-zinc-900 border border-teal-900/60 p-5 space-y-2">
   <h2 className="text-xl font-black text-white">Ajustes para a inChurch</h2>
   <p className="text-sm text-zinc-400">Toda alteração feita no site que a API da inChurch não aceita (célula é somente leitura) fica registrada aqui. Exporte o arquivo e importe numa IA ou aplique manualmente na inChurch; depois marque como aplicado.</p>
   <div className="flex flex-wrap gap-2 pt-1">
    <button onClick={download} disabled={!pend.length} className="px-4 py-2.5 rounded-xl bg-teal-600 text-white text-sm font-bold disabled:opacity-40 cursor-pointer flex gap-2"><Download className="w-4 h-4"/>Exportar pendentes (JSON)</button>
    <button onClick={async()=>{await navigator.clipboard.writeText(exportData());setNotice('Copiado! Cole onde quiser.');}} disabled={!pend.length} className="px-4 py-2.5 rounded-xl bg-zinc-800 text-white text-sm font-bold disabled:opacity-40 cursor-pointer flex gap-2"><Copy className="w-4 h-4"/>Copiar</button>
   </div>{notice&&<p className="text-sm text-teal-300">{notice}</p>}
  </div>
  <p className="text-sm text-zinc-400">{pend.length} pendente(s) · {rows.length-pend.length} aplicado(s)</p>
  {rows.map(r=><div key={r.id} className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 flex flex-wrap gap-3 justify-between">
   <div><p className="text-sm font-bold text-white flex gap-2">{r.status==='pendente'?<Clock className="w-4 h-4 text-amber-400"/>:<CheckCircle2 className="w-4 h-4 text-emerald-400"/>}{r.cells?.name||'Célula'} · {r.kind}</p>
   <p className="text-xs text-zinc-400 mt-1">{JSON.stringify(r.payload)} · {new Date(r.created_at).toLocaleString('pt-BR')} · {r.created_by||''}</p></div>
   {r.status==='pendente'&&<button onClick={()=>mark(r.id)} className="px-3 py-2 rounded-lg bg-emerald-700 text-white text-xs font-bold cursor-pointer">Marcar aplicado</button>}
  </div>)}
  {!rows.length&&<p className="text-sm text-zinc-500">Nenhum ajuste registrado ainda.</p>}
 </div>;};
