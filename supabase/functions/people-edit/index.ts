// People Editar com RBAC hierarquico; 403 fora do escopo.
const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type"};
const json=(b:any,s=200)=>new Response(JSON.stringify(b),{status:s,headers:{...cors,"Content-Type":"application/json"}});
Deno.serve(async(req)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
 const SB=Deno.env.get("SUPABASE_URL")!,SR=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
 const auth=req.headers.get("Authorization")||"";
 const u=await fetch(`${SB}/auth/v1/user`,{headers:{apikey:SR,Authorization:auth}}).then(r=>r.json()).catch(()=>null);
 if(!u?.email)return json({error:"login"},401);
 const H={apikey:SR,Authorization:`Bearer ${SR}`};
 const get=async(p:string)=>fetch(`${SB}/rest/v1/${p}`,{headers:H}).then(r=>r.json());
 const {person_id,fields}=await req.json().catch(()=>({}));
 if(!person_id||!fields)return json({error:"person_id/fields"},400);
 const allowed=["phone","email","address","birth_date","name"];
 const clean=Object.fromEntries(Object.entries(fields).filter(([k])=>allowed.includes(k)));
 const [me]=await get(`app_profiles?email=eq.${encodeURIComponent(u.email)}&select=*`);
 const [target]=await get(`members?id=eq.${person_id}&select=id,full_name,email`);
 if(!me||!target)return json({error:"nao encontrado"},404);
 const role=me.role; const isSelf=target.email?.toLowerCase()===u.email.toLowerCase();
 // papel do alvo pela lideranca nas celulas
 const cells=await get(`cells?select=id,name,network,leaders,supervisors`);
 const inList=(list:any[])=>Array.isArray(list)&&list.some((x:any)=>String(x.name||"").toLowerCase()===String(target.full_name||"").toLowerCase());
 const targetIsLeader=cells.some((c:any)=>inList(c.leaders));
 const targetIsSupervisor=cells.some((c:any)=>inList(c.supervisors));
 const roster=await get(`cell_roster?member_id=eq.${person_id}&select=cell_id,role`);
 let ok=isSelf;
 if(role==="pastor"||role==="admin")ok=true;
 else if(role==="supervisor"&&targetIsLeader&&!targetIsSupervisor){
   const myCells=await get(`cells?select=id,supervisors`);
   ok=roster.some((r:any)=>myCells.some((c:any)=>c.id===r.cell_id));
 }
 else if(role==="lider"&&!targetIsLeader&&!targetIsSupervisor){
   const mine=await get(`cell_roster?display_name=ilike.${encodeURIComponent(me.full_name||"")}&role=eq.leader&select=cell_id`);
   ok=roster.some((r:any)=>mine.some((m:any)=>m.cell_id===r.cell_id));
 }
 if(!ok)return json({error:"403: fora do escopo hierarquico"},403);
 const key=Deno.env.get("INCHURCH_API_KEY"),secret=Deno.env.get("INCHURCH_API_SECRET");
 if(!key||!secret)return json({error:"segredos inChurch nao configurados"},503);
 const basic=btoa(`${key}:${secret}`);
 const r=await fetch(`https://api.inchurch.com.br/public/v1/people/${person_id}/`,{method:"PATCH",
  headers:{Authorization:`Basic ${basic}`,"Content-Type":"application/json"},body:JSON.stringify(clean)});
 const body=await r.text();
 if(!r.ok)return json({error:`inChurch ${r.status}`,detail:body.slice(0,300)},502);
 await fetch(`${SB}/rest/v1/members?id=eq.${person_id}`,{method:"PATCH",headers:{...H,"Content-Type":"application/json",Prefer:"return=minimal"},body:JSON.stringify(clean)});
 return json({ok:true});
});
