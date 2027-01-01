export default {
 async fetch(request, env) {
  const url = new URL(request.url);
  if (url.pathname === '/api/feedback') return feedback(request, env, url);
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

const currentPrompts = [
  "Name or username (optional)",
  "What was your first impression?",
  "What was the creepiest moment, if any?",
  "Where did your playthrough end?",
  "Before seeing any hints, what do you think was happening to Namiko?",
  "Did you ever feel lost or confused?",
  "How did movement and combat feel?",
  "How did you find the amount of reading?",
  "How did you feel about the amount of combat?",
  "Did anything break your immersion?",
  "How well did the game run on your computer?",
  "Did you encounter any bugs?",
  "If you saved, loaded or respawned, did your progress come back as expected?",
  "Roughly how long did you play?",
  "Would you genuinely want to continue playing?",
  "What moment stayed with you most after playing?",
  "What other games, if any, did Namiko remind you of?",
  "What was your favourite part?",
  "What was your least favourite part?",
  "What would you change?",
  "How would you rate the experience out of 10?",
  "Did you see the little girl?",
  "Did you find the doll charm?",
  "Did you look through the peephole at the temple?",
  "Did you figure out the missing statue puzzle?",
  "Did you understand how to use the charm and spell together?",
  "Did you find the hidden room containing the Castle Key?",
  "How far did you get?",
  "Did you see the “Thank you for playing” screen?"
];

// Keep accepting the original questionnaire from tabs opened before deployment.
const legacyPrompts = [
  "Name or username (optional)",
  "What was your first impression?",
  "What was the creepiest moment, if any?",
  "Where did your playthrough end?",
  "Before seeing any hints, what do you think was happening to Namiko?",
  "Did you ever feel lost or confused?",
  "How did movement and combat feel?",
  "Did anything break your immersion?",
  "Did you encounter any bugs?",
  "If you saved, loaded or respawned, did your progress come back as expected?",
  "Roughly how long did you play?",
  "Would you genuinely want to continue playing?",
  "What was your favourite part?",
  "What was your least favourite part?",
  "What would you change?",
  "How would you rate the experience out of 10?",
  "Did you see the little girl?",
  "Did you find the doll charm?",
  "Did you look through the peephole at the temple?",
  "Did you figure out the missing statue puzzle?",
  "Did you understand how to use the charm and spell together?",
  "Did your playthrough end at the temple?",
  "Did you see the “Thank you for playing” screen?"
];

async function feedback(request, env, url) {
  const reply = (status) => Response.json({ok:status===200}, {
    status, headers:{'Cache-Control':'no-store'}
  });
  if (request.method !== 'POST') return reply(405);
  if (request.headers.get('Origin') !== url.origin) return reply(403);
  if (request.headers.get('Content-Type')?.split(';')[0] !== 'application/json') return reply(415);
  if (!env.RESEND_API_KEY || !env.SIGNUP_NOTIFY_EMAIL) return reply(503);
  if (Number(request.headers.get('Content-Length')) > 100000) return reply(413);
  let data;
  try {
    const raw = await request.text();
    if (raw.length > 100000) return reply(413);
    data = JSON.parse(raw);
  } catch { return reply(400); }
  if (!data || data.company !== '' || typeof data.id !== 'string' ||
      !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(data.id)) return reply(400);
  const answers = data.answers;
  const prompts = answers?.length === legacyPrompts.length ? legacyPrompts : currentPrompts;
  if (!Array.isArray(answers) || answers.length !== prompts.length ||
      answers.some((value,i)=>typeof value !== 'string' || value.length > (i===0?60:1300)) ||
      !answers.slice(1).some(value=>value.trim())) return reply(400);

  const player = answers[0].replace(/[^\p{L}\p{N} ._@-]/gu,'').trim() || 'Anonymous';
  const text = ['NAMIKO | Private playtest feedback',
    ...prompts.map((prompt,i)=>(i+1)+'. '+prompt+'\n'+(answers[i].trim() || 'Skipped'))
  ].join('\n\n');
  try {
    const result = await fetch('https://api.resend.com/emails', {
      method:'POST',
      headers:{
        'Authorization':'Bearer '+env.RESEND_API_KEY,
        'Content-Type':'application/json',
        'Idempotency-Key':'feedback/'+data.id
      },
      body:JSON.stringify({
        from:'Namiko <notifications@namiko.co.uk>',
        to:[env.SIGNUP_NOTIFY_EMAIL],
        subject:'NAMIKO | Playtest feedback — '+player,
        text
      })
    });
    return reply(result.ok ? 200 : 502);
  } catch { return reply(502); }
}
