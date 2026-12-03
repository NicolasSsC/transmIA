import { createHmac, timingSafeEqual } from 'node:crypto';

const authOrigin = 'https://supabase-auth-production-da485e1d.up.railway.app';
const accountUrl = 'https://cuenta-movil-production.up.railway.app/';
const mailContent = {
  signup: {
    subject: 'Confirma tu correo en transmIA',
    instruction: 'Abre este enlace para confirmar tu correo. Luego vuelve a transmIA e inicia sesión.',
  },
  recovery: {
    subject: 'Restablece tu contraseña de transmIA',
    instruction: 'Abre este enlace para elegir otra contraseña.',
  },
};

function verifyMailSignature(req, body, secret) {
  const id = req.headers.get('webhook-id');
  const stamp = req.headers.get('webhook-timestamp');
  const signatures = req.headers.get('webhook-signature');
  if (!id || !stamp || !signatures || !/^\d+$/.test(stamp)) return null;
  if (Math.abs(Date.now() / 1000 - Number(stamp)) > 300) return null;
  const key = Buffer.from(secret.replace(/^v1,whsec_/, ''), 'base64');
  if (key.length < 24) return null;
  const digest = createHmac('sha256', key).update(id + '.' + stamp + '.' + body).digest();
  for (const signature of signatures.split(' ')) {
    if (!signature.startsWith('v1,')) continue;
    const bytes = Buffer.from(signature.slice(3), 'base64');
    if (bytes.length === digest.length && timingSafeEqual(bytes, digest)) return id;
  }
  return null;
}

function mailError(status, message) {
  return Response.json({ error: { http_code: status, message } }, { status });
}

async function sendAuthEmail(req) {
  const apiKey = process.env.RESEND_API_KEY;
  const sender = process.env.AUTH_EMAIL_FROM;
  const secret = process.env.AUTH_EMAIL_HOOK_SECRET;
  if (!apiKey || !sender || !secret) return mailError(503, 'Servicio de correo por configurar');
  const body = await req.text();
  const id = verifyMailSignature(req, body, secret);
  if (!id) return mailError(401, 'Firma inválida');

  let payload;
  try { payload = JSON.parse(body); }
  catch { return mailError(400, 'Solicitud inválida'); }
  const action = payload?.email_data?.email_action_type;
  const token = payload?.email_data?.token_hash;
  const to = payload?.user?.email;
  const content = action === 'signup' || action === 'recovery' ? mailContent[action] : null;
  if (!content || typeof token !== 'string' || !token || typeof to !== 'string' || !to) {
    return mailError(400, 'Tipo de correo o datos inválidos');
  }
  const url = new URL('/verify', authOrigin);
  url.search = new URLSearchParams({ token, type: action, redirect_to: accountUrl }).toString();
  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + apiKey, 'Content-Type': 'application/json', 'Idempotency-Key': id },
      signal: AbortSignal.timeout(4000),
      body: JSON.stringify({
        from: sender, to: [to], subject: content.subject,
        text: content.instruction + '\n\n' + url.href + '\n\nSi no solicitaste este correo, puedes ignorarlo.',
      }),
    });
    if (!response.ok) {
      console.warn('Resend HTTP', response.status);
      return mailError(503, 'El proveedor no aceptó el correo');
    }
    return Response.json({});
  } catch {
    return mailError(503, 'El servicio de correo no respondió');
  }
}

const html = `<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Cuenta · Taller</title><style>body{background:#faf9f6;color:#252821;font:17px system-ui;margin:0}main{max-width:26rem;margin:12vh auto;padding:24px}label,input,button{display:block}input,button{box-sizing:border-box;width:100%;padding:14px;margin:8px 0 18px;border-radius:6px;font:inherit}input{border:1px solid #aaa}button{background:#252821;color:white;border:0}p{line-height:1.5}</style><main><h1 id="heading">Cuenta de Taller</h1><p role="status" id="status"></p><form id="form" hidden><label>Nueva contraseña<input id="password" type="password" minlength="8" maxlength="128" autocomplete="new-password" required></label><label>Repite la contraseña<input id="confirm" type="password" autocomplete="new-password" required></label><button>Guardar contraseña</button></form></main><script>
const fragment=new URLSearchParams(location.hash.slice(1));
const params=new URLSearchParams(location.search);
let token=fragment.get('access_token');
history.replaceState(null,'',location.pathname);
const form=document.querySelector('form'), message=document.querySelector('#status'), button=form.querySelector('button');
if(token && fragment.get('type')==='recovery'){
 document.querySelector('h1').textContent='Elige una nueva contraseña';
 message.textContent='Usa al menos ocho caracteres.'; form.hidden=false;
}else if(token && fragment.get('type')==='signup'){
 document.querySelector('h1').textContent='Verificación de correo';
 void verifyEmail(token);
 token=null;
}else if(fragment.has('error') || params.has('error')){
 message.textContent='El enlace venció o ya se usó. Si tu cuenta sigue pendiente, solicita otro enlace en la app.';
}else{message.textContent='Abre el enlace más reciente que recibiste de Taller. Si venció, solicita otro en la app.';}
async function verifyEmail(accessToken){
 message.textContent='Comprobando la confirmación…';
 try{
  const response=await fetch('https://supabase-auth-production-da485e1d.up.railway.app/user',
    {headers:{Authorization:'Bearer '+accessToken}});
  if(response.status===401 || response.status===403){
   message.textContent='El enlace ya no es válido. Si tu cuenta sigue pendiente, solicita otro enlace en la app.';
   return;
  }
  if(!response.ok) throw new Error('Auth unavailable');
  const user=await response.json();
  message.textContent=user.email_confirmed_at
    ? 'Correo confirmado. Ya puedes iniciar sesión en la app.'
    : 'Tu correo sigue pendiente. Solicita otro enlace en la app.';
 }catch{
  message.textContent='No se pudo comprobar la confirmación. Recarga desde el enlace del correo e inténtalo de nuevo.';
 }
}
form.onsubmit=async event=>{
 event.preventDefault();if(button.disabled || !token)return;
 const password=document.querySelector('#password').value;
 if(password!==document.querySelector('#confirm').value){message.textContent='Las contraseñas deben coincidir.';return;}
 button.disabled=true;
 try{
  const response=await fetch('https://supabase-auth-production-da485e1d.up.railway.app/user',{method:'PUT',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify({password})});
  if(!response.ok){message.textContent=response.status===401||response.status===403?'El enlace venció. Solicita otro desde la app.':'No se pudo guardar. Prueba con otra contraseña o solicita otro enlace.';return;}
  token=null;form.reset();form.hidden=true;message.textContent='Contraseña actualizada. Vuelve a Taller e inicia sesión con ella.';
 }catch{message.textContent='Revisa la conexión y vuelve a intentarlo.';}finally{button.disabled=false;}
};
</script></html>`;
export default {port:Number(process.env.PORT||3000),maxRequestBodySize:65536,fetch(req){if (req && new URL(req.url).pathname === '/hooks/auth-email') { return req.method === 'POST' ? sendAuthEmail(req) : mailError(405, 'Método no permitido'); } return new Response(html,{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src https://supabase-auth-production-da485e1d.up.railway.app; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"}})}};
