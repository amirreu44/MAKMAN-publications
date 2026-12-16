import test from'node:test';import assert from'node:assert/strict';import{publicationRun}from'../server/publish.mjs';
test('publication confirmation waits for the exact Pages workflow and exact source revision',()=>{
 const pages={head_sha:'selected',path:'.github/workflows/pages.yml',status:'completed',conclusion:'success'};
 assert.equal(publicationRun({workflow_runs:[]},'selected'),undefined,'A newly registered repository can have no runs yet');
 assert.equal(publicationRun({workflow_runs:[{...pages,path:'.github/workflows/other.yml'},{...pages,head_sha:'old'}]},'selected'),undefined,'Another workflow or revision cannot confirm publication');
 assert.equal(publicationRun({workflow_runs:[pages]},'selected'),pages);
});
