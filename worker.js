export default {
 async fetch(request, env) {
  const url = new URL(request.url);
  if (url.pathname !== '/api/signup') return env.ASSETS.fetch(request);
  const reply = (body,status=200) => Response.json(body,{status,headers:{'Cache-Control':'no-store'}});
  if(request.method !== 'POST') return reply({error:'Method not allowed'},405);
  if(request.headers.get('Origin') !== url.origin) return reply({error:'Invalid origin'},403);
  if(!env.RESEND_API_KEY || !env.SIGNUP_NOTIFY_EMAIL) return reply({error:'Registration is temporarily unavailable.'},503);
  try {
   const raw=await request.text();
   if(raw.length>2048) return reply({error:'Invalid request'},400);
   const {email,list,consent,company}=JSON.parse(raw);
   if(company) return reply({error:'Invalid request'},400);
   if(typeof email!=='string'||email.length>254||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||!['playtest','updates'].includes(list)||consent!==true) return reply({error:'Please enter a valid email and consent.'},400);
   const address=email.trim().toLowerCase();
   const send=async(to,subject,body)=>fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+env.RESEND_API_KEY,'Content-Type':'application/json'},body:JSON.stringify({from:'Namiko <notifications@namiko.co.uk>',to:[to],subject,text:body})});
   const notice=await send(env.SIGNUP_NOTIFY_EMAIL,'Namiko signup: '+list,'Email: '+address+'\nList: '+list+'\nConsent: yes\nDate: '+new Date().toISOString());
   if(!notice.ok) return reply({error:'Registration could not be saved. Please try again later.'},502);
   const confirmation=await send(address,'Namiko — registration received','Thank you for registering your interest in Namiko. Your request for '+(list==='playtest'?'playtest invitations':'development updates')+' has been received. This does not guarantee playtest access. To withdraw your request, contact '+env.SIGNUP_NOTIFY_EMAIL+'.');
   return reply({ok:true,confirmationSent:confirmation.ok});
  } catch {return reply({error:'Could not complete registration. Please try again.'},400);}
 }
};