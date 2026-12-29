import { Router } from 'express';
import { contextRequest, ventureRequest } from '../knowledge.js';
const router=Router();
for(const [path,handle] of [['/notes',contextRequest],['/venture',ventureRequest]]) router.all(path,async(req,res)=>{
  try {
    const headers=new Headers();headers.set('authorization',req.get('authorization')||'');
    res.json(await handle(req.method,new URL(req.originalUrl,'http://localhost'),headers,req.body));
  } catch(e) { res.status(e.status||500).json({error:e.message||'Context sync failed.'}); }
});
export default router;
