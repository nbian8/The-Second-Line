// One immutable frame per change; saving a replay only changes its archive metadata.
let connection
function database(){
  if(!connection)connection=new Promise((resolve,reject)=>{
    const request=indexedDB.open('second-line-solo-replays',1)
    request.onupgradeneeded=()=>{
      const db=request.result
      db.createObjectStore('archives',{keyPath:'code'})
      db.createObjectStore('frames',{keyPath:['code','sequence']})
    }
    request.onerror=()=>{connection=null;reject(request.error)}
    request.onsuccess=()=>resolve(request.result)
  })
  return connection
}
async function transact(names,mode,work){
  const db=await database()
  return new Promise((resolve,reject)=>{
    const tx=db.transaction(names,mode)
    let result
    tx.oncomplete=()=>resolve(result)
    tx.onabort=()=>reject(tx.error||Error('儲存作業中斷'))
    try{work(tx,v=>{result=v})}catch(error){tx.abort();reject(error)}
  })
}
function range(code){return IDBKeyRange.bound([code,0],[code,Number.MAX_SAFE_INTEGER])}
export function getArchive(code){
  return transact(['archives'],'readonly',(tx,done)=>{
    const req=tx.objectStore('archives').get(code)
    req.onsuccess=()=>done(req.result)
  })
}
export async function createArchive(){
  const archive={mode:'solo',code:crypto.randomUUID(),start:Date.now(),end:null,title:'單人全流程測試',status:'active',players:['boy','worker','driver','guard'],sequence:0}
  await transact(['archives'],'readwrite',tx=>tx.objectStore('archives').add(archive))
  return archive
}
export async function appendFrames(code,frames,close){
  if(!frames.length&&!close)return
  return transact(['archives','frames'],'readwrite',(tx,done)=>{
    const archives=tx.objectStore('archives'), rows=tx.objectStore('frames'),req=archives.get(code)
    req.onsuccess=()=>{
      const archive=req.result
      if(!archive||archive.status!=='active'){tx.abort();return}
      for(const frame of frames)rows.add({code,sequence:++archive.sequence,frame})
      if(close)Object.assign(archive,close,{status:'draft',expires:close.end+86400000})
      archives.put(archive);done(archive)
    }
  })
}
export function saveReplay(code){
  return transact(['archives'],'readwrite',(tx,done)=>{
    const store=tx.objectStore('archives'),req=store.get(code)
    req.onsuccess=()=>{
      const a=req.result
      if(!a||!['draft','saved'].includes(a.status)||a.expires<=Date.now()){tx.abort();return}
      a.status='saved';delete a.expires;store.put(a);done(a)
    }
  })
}
export function discardDraft(code){
  return transact(['archives','frames'],'readwrite',tx=>{
    const store=tx.objectStore('archives'),req=store.get(code)
    req.onsuccess=()=>{if(req.result?.status==='draft'){store.delete(code);tx.objectStore('frames').delete(range(code))}}
  })
}
export async function listArchives(){
  const all=await transact(['archives'],'readonly',(tx,done)=>{
    const req=tx.objectStore('archives').getAll();req.onsuccess=()=>done(req.result)
  })
  const expired=all.filter(a=>a.status==='draft'&&a.expires<=Date.now())
  await Promise.all(expired.map(a=>discardDraft(a.code)))
  return all.filter(a=>a.status==='saved'||a.status==='draft'&&a.expires>Date.now()).sort((a,b)=>b.end-a.end)
}
export function readReplay(code){
  return transact(['archives','frames'],'readonly',(tx,done)=>{
    const meta=tx.objectStore('archives').get(code), rows=tx.objectStore('frames').getAll(range(code))
    rows.onsuccess=()=>{
      if(!meta.result||meta.result.status!=='saved'){done(null);return}
      const {sequence,...archive}=meta.result
      done({format:'second-line-replay-v1',archive,frames:rows.result.map(r=>r.frame)})
    }
  })
}
