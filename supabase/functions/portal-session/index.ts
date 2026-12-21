import { sessionHandler } from './handler.ts';
import { projectVerifier } from './verify.ts';

declare const Deno: {
  env: {get(name:string):string|undefined};
  serve(handler:(request:Request)=>Promise<Response>):void;
};

Deno.serve(sessionHandler(projectVerifier({
  VITE_SUPABASE_URL: Deno.env.get('SUPABASE_URL'),
  VITE_SUPABASE_ANON_KEY: Deno.env.get('SUPABASE_ANON_KEY'),
})));
