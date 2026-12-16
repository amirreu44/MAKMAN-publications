import fs from'node:fs/promises';import{execFileSync}from'node:child_process';import{github}from'../server/github.mjs';
const config=JSON.parse(await fs.readFile('config.json','utf8')),root=process.cwd(),{api}=github(config,root),marker='Independent MAKMAN Publications viewer. No artist-site code or private drafts.';
const user=await api('/user');if(user.login!==config.owner)throw Error('Unexpected GitHub account.');
let repository;try{repository=await api('/repos/'+config.owner+'/'+config.repository);if(repository.description!==marker)throw Error('The repository name is already in use; nothing was changed.');}catch(error){if(error.status!==404)throw error;repository=await api('/user/repos','POST',{name:config.repository,description:marker,private:false,auto_init:false});}
const git=args=>execFileSync('git',['-c','safe.directory='+root,...args],{encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
try{git(['rev-parse','--git-dir']);}catch{git(['init','-b','main']);}
git(['config','user.name',config.owner]);git(['config','user.email',config.owner+'@users.noreply.github.com']);
let origin;try{origin=git(['remote','get-url','origin']);}catch{git(['remote','add','origin',repository.clone_url]);origin=repository.clone_url;}if(origin!==repository.clone_url)throw Error('Unexpected existing Git remote.');
try{await api('/repos/'+config.owner+'/'+config.repository+'/pages');}catch(error){if(error.status!==404)throw error;await api('/repos/'+config.owner+'/'+config.repository+'/pages','POST',{build_type:'workflow'});}
console.log(JSON.stringify({repository:repository.html_url,url:config.url,pages:'workflow'}));
