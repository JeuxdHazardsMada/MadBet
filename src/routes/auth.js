import { Router } from 'express';
import { supabaseAuth, supabaseForUser } from '../supabase.js';
const router=Router();
const emailPattern=/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const publicUser=user=>({id:user.id,email:user.email,fullName:user.user_metadata?.full_name||user.user_metadata?.fullName||user.email?.split('@')[0]||'Joueur'});

router.post('/register',async(req,res)=>{
  const {fullName,email,password}=req.body||{};
  const cleanEmail=typeof email==='string'?email.trim().toLowerCase():'';
  if(typeof fullName!=='string'||!fullName.trim()||!emailPattern.test(cleanEmail)||typeof password!=='string'||password.length<10)
    return res.status(400).json({error:'Nom complet, adresse e-mail valide et mot de passe de 10 caractères minimum requis.'});
  try{
    const {data,error}=await supabaseAuth.auth.signUp({email:cleanEmail,password,options:{data:{full_name:fullName.trim()}}});
    if(error){
      const msg=error.message||'';
      if(/already|registered|exists/i.test(msg)) return res.status(409).json({error:'Cette adresse e-mail est déjà associée à un compte. Essayez de vous connecter.'});
      if(/email.*disabled|provider.*disabled/i.test(msg)) return res.status(400).json({error:'L’authentification e-mail est désactivée dans Supabase. Activez Authentication > Providers > Email.'});
      return res.status(400).json({error:msg});
    }
    if(!data.user) return res.status(400).json({error:'Supabase n’a pas créé le compte. Vérifiez Authentication > Providers > Email.'});
    const needsVerification=!data.session;
    res.status(201).json({message:needsVerification?'Compte créé. Vérifiez votre boîte e-mail pour confirmer votre adresse.':'Compte créé.',requiresEmailVerification:needsVerification,token:data.session?.access_token||null,user:publicUser(data.user)});
  }catch(e){res.status(500).json({error:e.message||'Erreur pendant la création du compte.'});}
});

router.post('/verify-email',async(req,res)=>{
  const {email,token}=req.body||{};
  const cleanEmail=typeof email==='string'?email.trim().toLowerCase():'';
  if(!emailPattern.test(cleanEmail)||!/^[0-9A-Za-z-]{4,12}$/.test(token||'')) return res.status(400).json({error:'Adresse e-mail ou code de vérification invalide.'});
  const {data,error}=await supabaseAuth.auth.verifyOtp({email:cleanEmail,token,type:'email'});
  if(error) return res.status(400).json({error:error.message||'Code invalide ou expiré. Vérifiez votre e-mail.'});
  res.json({token:data.session?.access_token||null,user:data.user?publicUser(data.user):null});
});

router.post('/login',async(req,res)=>{
  const {email,password}=req.body||{};
  const cleanEmail=typeof email==='string'?email.trim().toLowerCase():'';
  if(!emailPattern.test(cleanEmail)||typeof password!=='string'||!password) return res.status(400).json({error:'Adresse e-mail ou mot de passe invalide.'});
  const {data,error}=await supabaseAuth.auth.signInWithPassword({email:cleanEmail,password});
  if(error||!data.session) return res.status(401).json({error:'Connexion impossible. Vérifiez l’adresse e-mail, le mot de passe et la confirmation de votre e-mail.'});
  res.json({token:data.session.access_token,user:publicUser(data.user)});
});

router.get('/me',async(req,res)=>{
  const token=(req.headers.authorization||'').replace(/^Bearer\s+/,'');
  if(!token)return res.status(401).json({error:'Connexion requise.'});
  const client=supabaseForUser(token);const {data:{user},error}=await client.auth.getUser(token);
  if(error||!user)return res.status(401).json({error:'Session invalide ou expirée.'});
  res.json({user:{...publicUser(user),createdAt:user.created_at}});
});
router.post('/logout',async(req,res)=>{
  const token=(req.headers.authorization||'').replace(/^Bearer\s+/,'');
  if(!token)return res.status(204).end();
  const client=supabaseForUser(token);const {error}=await client.auth.signOut();
  if(error)return res.status(400).json({error:error.message});
  res.status(204).end();
});
export default router;
