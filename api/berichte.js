// Berichte aus den automatischen Prüfläufen (nur angemeldet; Mandatsmonitor nur Administrator).
const {sessionFromRequest}=require('../lib/auth.cjs');
const {berichte,ARTEN}=require('../lib/berichte.cjs');
function createHandler(deps={sessionFromRequest,data:()=>require('../lib/berichte-data.cjs')}) {
  return async(req,res)=>{
    res.setHeader('Cache-Control','private, no-store, max-age=0');res.setHeader('Vary','Cookie');
    try {
      if(req.method!=='GET')return res.status(405).setHeader('Allow','GET').end();
      const actor=await deps.sessionFromRequest(req);
      if(actor.mustChangePassword)throw Object.assign(Error('Bitte zuerst ein eigenes Passwort festlegen.'),{status:428});
      const store=berichte(deps.data()),id=String(req.query?.id || '');
      if(id)return res.status(200).json(store.get(id,actor.role));
      return res.status(200).json({arten:ARTEN,berichte:store.list(actor.role)});
    }catch(error){
      const status=error.status || 503;
      return res.status(status).json({error:status<500?error.message:'Berichte sind gerade nicht verfügbar.'});
    }
  };
}
module.exports=createHandler();module.exports.createHandler=createHandler;
