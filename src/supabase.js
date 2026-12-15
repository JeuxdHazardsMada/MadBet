import { createClient } from '@supabase/supabase-js';
const url=process.env.SUPABASE_URL;
const publishableKey=process.env.SUPABASE_PUBLISHABLE_KEY;
if(!url||!publishableKey) throw new Error('Configurez SUPABASE_URL et SUPABASE_PUBLISHABLE_KEY dans le fichier .env.');
export const supabaseAuth=createClient(url,publishableKey,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
export function supabaseForUser(accessToken){return createClient(url,publishableKey,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},global:{headers:{Authorization:`Bearer ${accessToken}`}}});}
