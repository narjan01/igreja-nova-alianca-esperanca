import { createClient } from 'jsr:@supabase/supabase-js@2';
const cors={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization, x-client-info, apikey, content-type'};
const esc=(t:string)=>t.replaceAll('&','&amp;').replaceAll('<','&lt;');
async function sendMailStartTls(opts: {
  host: string; port: number; user: string; pass: string;
  from: string; to: string; subject: string; html: string;
}) {
  const encoder = new TextEncoder();
  const decoder = new TextDecoder();
  let conn: Deno.Conn = await Deno.connect({ hostname: opts.host, port: opts.port });
  let buffer = '';

  const readReply = async (): Promise<string> => {
    const chunk = new Uint8Array(4096);
    while (true) {
      const lines = buffer.split('\r\n').filter(Boolean);
      const last = lines[lines.length - 1];
      if (last && /^\d{3} /.test(last)) {
        const reply = buffer;
        buffer = '';
        return reply;
      }
      const n = await conn.read(chunk);
      if (n === null) throw new Error('Conexão SMTP encerrada pelo servidor');
      buffer += decoder.decode(chunk.subarray(0, n));
    }
  };
  const cmd = async (line: string, expect: string) => {
    await conn.write(encoder.encode(line + '\r\n'));
    const reply = await readReply();
    if (!reply.startsWith(expect)) {
      throw new Error(`SMTP respondeu: ${reply.trim().split('\r\n').pop()}`);
    }
    return reply;
  };

  try {
    await readReply(); // saudação 220
    await cmd('EHLO novaliancaesperancajp.com.br', '250');
    await cmd('STARTTLS', '220');
    conn = await Deno.startTls(conn as Deno.TcpConn, { hostname: opts.host });
    buffer = '';
    await cmd('EHLO novaliancaesperancajp.com.br', '250');
    await cmd('AUTH LOGIN', '334');
    await cmd(btoa(opts.user), '334');
    await cmd(btoa(opts.pass), '235');
    await cmd(`MAIL FROM:<${opts.user}>`, '250');
    await cmd(`RCPT TO:<${opts.to}>`, '250');
    await cmd('DATA', '354');
    const subject64 = btoa(String.fromCharCode(...encoder.encode(opts.subject)));
    const html64 = btoa(String.fromCharCode(...encoder.encode(opts.html)));
    const message = [
      `From: ${opts.from}`,
      `To: ${opts.to}`,
      `Subject: =?UTF-8?B?${subject64}?=`,
      'MIME-Version: 1.0',
      'Content-Type: text/html; charset=UTF-8',
      'Content-Transfer-Encoding: base64',
      '',
      html64.replace(/(.{76})/g, '$1\r\n'),
      '.',
    ].join('\r\n');
    await cmd(message, '250');
    await cmd('QUIT', '221').catch(() => {});
  } finally {
    try { conn.close(); } catch { /* já fechada */ }
  }
}


Deno.serve(async(req)=>{
 if(req.method==='OPTIONS')return new Response('ok',{headers:cors});
 try{
  const admin=createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const body=await req.json();
  if(body.action==='rate'){
   const nota=Number(body.nota); if(!(nota>=1&&nota<=5))return Response.json({error:'Nota inválida'},{status:400,headers:cors});
   const {data:c}=await admin.from('consolidations').select('id,satisfaction,rating_token').eq('id',body.id).maybeSingle();
   if(!c||c.rating_token!==body.token)return Response.json({error:'Link inválido'},{status:400,headers:cors});
   if(c.satisfaction)return Response.json({ok:true,already:true,satisfaction:c.satisfaction},{headers:cors});
   const {error}=await admin.from('consolidations').update({satisfaction:nota,satisfaction_at:new Date().toISOString()}).eq('id',c.id).is('satisfaction',null);
   if(error)throw error;
   return Response.json({ok:true,satisfaction:nota},{headers:cors});
  }
  if(body.action==='comment'){
   const {data:c}=await admin.from('consolidations').select('id,rating_token,satisfaction_comment').eq('id',body.id).maybeSingle();
   if(!c||c.rating_token!==body.token)return Response.json({error:'Link inválido'},{status:400,headers:cors});
   if(c.satisfaction_comment)return Response.json({ok:true,already:true},{headers:cors});
   await admin.from('consolidations').update({satisfaction_comment:String(body.comment||'').slice(0,1000)}).eq('id',c.id).is('satisfaction_comment',null);
   return Response.json({ok:true},{headers:cors});
  }
  // notify: exige usuário logado
  const supa=createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_ANON_KEY')!,{global:{headers:{Authorization:req.headers.get('Authorization')??''}}});
  const {data:{user}}=await supa.auth.getUser(); if(!user)return Response.json({error:'Não autenticado'},{status:401,headers:cors});
  const {data:c}=await admin.from('consolidations').select('*').eq('id',body.id).maybeSingle();
  if(!c)return Response.json({error:'Registro não encontrado'},{status:404,headers:cors});
  const ids=[...(c.consolidator_member_ids||[]),...(c.integrated_member_ids||[])];
  const {data:members}=ids.length?await admin.from('members').select('id,full_name,email').in('id',ids):{data:[]};
  const byId=new Map((members||[]).map((m:any)=>[m.id,m]));
  const date=c.record_date?new Date(c.record_date+'T12:00:00').toLocaleDateString('pt-BR'):'';
  const photo=c.photo_url?`<p><img src="${c.photo_url}" style="max-width:100%;border-radius:12px"></p>`:'';
  const foot=`<p style="color:#666">Nova Aliança Esperança — João Pessoa, PB<br><a href="https://novaliancaesperancajp.com.br">novaliancaesperancajp.com.br</a></p>`;
  const send=async(to:string,subject:string,html:string)=>sendMailStartTls({host:Deno.env.get('SMTP_HOST')!,port:Number(Deno.env.get('SMTP_PORT')||587),user:Deno.env.get('SMTP_USER')!,pass:Deno.env.get('SMTP_PASS')!,from:'Nova Aliança Esperança <suporte@novaliancaesperancajp.com.br>',to,subject,html});
  let sent=0;
  for(const id of (c.consolidator_member_ids||[])){const m=byId.get(id);if(!m?.email)continue;
   await send(m.email,`Novo registro de ${c.kind.toLowerCase()} — ${c.integrated}`,`<p>Olá, ${esc(m.full_name)}!</p><p>Um novo registro de ${esc(c.kind.toLowerCase())} foi realizado em que você está como ${c.kind==='Acolhimento'?'Acolhedor':'Consolidador'}.</p><p><b>Resumo do registro:</b><br>Vida acompanhada: ${esc(c.integrated)}<br>Data: ${date} (${esc(c.cell_name)})<br>Tipo: ${esc(c.kind)}</p>${photo}<p>Muito obrigado pelo seu serviço, cuidado e disposição neste tempo. Que Deus continue abençoando a sua vida e o seu ministério!</p>${foot}`);sent++;}
  const faces=['😠','😕','😐','😊','🤩'],labels=['Muito insatisfeito','Pouco satisfeito','Neutro','Satisfeito','Muito satisfeito'];
  const links=faces.map((f,i)=>`<a href="https://novaliancaesperancajp.com.br/?avaliar=${c.id}&nota=${i+1}&token=${c.rating_token}" style="text-decoration:none;font-size:40px;margin:0 8px" title="${labels[i]}">${f}</a>`).join('');
  for(const id of (c.integrated_member_ids||[])){const m=byId.get(id);if(!m?.email)continue;
   await send(m.email,'Como foi o seu momento na Nova Aliança Esperança?',`<p>Olá, ${esc(m.full_name)}! Tudo bem?</p><p>Você recebeu uma ${esc(c.kind.toLowerCase())} de ${esc(c.consolidator)} no dia ${date} (${esc(c.cell_name)}).</p><p>Foi uma alegria muito grande estar com você! Queremos muito saber: o que você achou?</p><p>Responda nossa pesquisa rápida e sincera sobre como você se sentiu nesse último momento. É só clicar na carinha que melhor representa a sua experiência:</p><p style="text-align:center">${links}</p><p style="text-align:center;color:#666;font-size:12px">${labels.join(' · ')}</p>${photo}<p>Conte sempre conosco!</p>${foot}`);sent++;}
  return Response.json({ok:true,sent},{headers:cors});
 }catch(e){return Response.json({error:e instanceof Error?e.message:String(e)},{status:500,headers:cors});}
});
