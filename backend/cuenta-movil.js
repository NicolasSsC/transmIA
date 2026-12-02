const html = `<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Cuenta · Taller</title><style>body{background:#faf9f6;color:#252821;font:17px system-ui;margin:0}main{max-width:26rem;margin:12vh auto;padding:24px}label,input,button{display:block}input,button{box-sizing:border-box;width:100%;padding:14px;margin:8px 0 18px;border-radius:6px;font:inherit}input{border:1px solid #aaa}button{background:#252821;color:white;border:0}p{line-height:1.5}</style><main><h1 id="heading">Cuenta de Taller</h1><p role="status" id="status"></p><form id="form" hidden><label>Nueva contraseña<input id="password" type="password" minlength="8" maxlength="128" autocomplete="new-password" required></label><label>Repite la contraseña<input id="confirm" type="password" autocomplete="new-password" required></label><button>Guardar contraseña</button></form></main><script>
const fragment=new URLSearchParams(location.hash.slice(1));
let token=fragment.get('access_token');
history.replaceState(null,'',location.pathname);
const form=document.querySelector('form'), message=document.querySelector('#status'), button=form.querySelector('button');
if(token && fragment.get('type')==='recovery'){
 document.querySelector('h1').textContent='Elige una nueva contraseña';
 message.textContent='Usa al menos ocho caracteres.'; form.hidden=false;
}else if(token && fragment.get('type')==='signup'){
 message.textContent='Correo confirmado. Ya puedes iniciar sesión en la app.';token=null;
}else{message.textContent='Abre el enlace más reciente que recibiste de Taller. Si venció, solicita otro en la app.';}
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
export default {port:Number(process.env.PORT||3000),fetch(){return new Response(html,{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src https://supabase-auth-production-da485e1d.up.railway.app; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"}})}};
