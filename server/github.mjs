import {execFileSync}from'node:child_process';
export function github(config,root=process.cwd()){
 const env={...process.env,GIT_TERMINAL_PROMPT:'0',GCM_INTERACTIVE:'Never'};
 const git=(args)=>execFileSync('git',['-c','safe.directory='+root,...args],{cwd:root,env,encoding:'utf8',stdio:['ignore','pipe','pipe'],timeout:90000}).trim();
 let token;
 const api=async(route,method='GET',body)=>{
  if(!token){const credential=execFileSync('git',['credential','fill'],{cwd:root,env,input:'protocol=https\nhost=github.com\npath='+config.owner+'/'+config.repository+'.git\n\n',encoding:'utf8',stdio:['pipe','pipe','ignore'],timeout:15000});token=credential.split(/\r?\n/).find(line=>line.startsWith('password='))?.slice(9);if(!token)throw Error('Sign in to GitHub with Git Credential Manager on this computer first.');}
  const response=await fetch('https://api.github.com'+route,{method,redirect:'error',headers:{Authorization:'Bearer '+token,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2026-03-10','Content-Type':'application/json'},body:body&&JSON.stringify(body),signal:AbortSignal.timeout(20000)});
  const data=response.status===204?null:await response.json();if(!response.ok)throw Object.assign(Error('GitHub '+method+' '+route+' ('+response.status+'): '+(data?.message??'Request failed')),{status:response.status});return data;
 };return{api,git};
}
