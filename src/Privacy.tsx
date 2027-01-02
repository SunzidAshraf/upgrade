import {useEffect,useState,type ReactNode} from "react";
import {seal,unseal} from "./vault";
import {isApp} from "./device";
import {useApp} from "./ui";

// Local privacy screen only. Device preferences must never travel with a backup.
const key="upgrade-privacy";
const read=():{check:string;credential?:string}|null=>JSON.parse(localStorage.getItem(key)||"null");
const random=()=>crypto.getRandomValues(new Uint8Array(32));
const canVerify=()=>!isApp && !!window.PublicKeyCredential && location.hostname!=="127.0.0.1";
const lock=()=>dispatchEvent(new Event("upgrade-lock"));
export function PrivacySettings(){
  const {toast,store}=useApp();
  const [config,set]=useState(read),[pass,type]=useState(""),[confirm,repeat]=useState("");
  if(store.mode==="demo")return null;
  function update(value:ReturnType<typeof read>){
    if(value)localStorage.setItem(key,JSON.stringify(value));else localStorage.removeItem(key);
    set(value);type("");repeat("");
  }
  async function save(){
    try{
      if(config){
        await unseal(config.check,pass);
        update(null);
      }else{
        if(pass.length<12||pass!==confirm)return toast("Enter the same 12+ character passphrase twice.");
        update({check:await seal("UpGrade",pass)});
      }
    }catch{toast("Check your passphrase and device storage.");}
  }
  async function register(){
    if(!config)return;
    try{
      await unseal(config.check,pass);
      const c=await navigator.credentials.create({publicKey:{
        challenge:random(),rp:{name:"UpGrade"},user:{id:random(),name:"Local planner",displayName:"Local planner"},
        pubKeyCredParams:[{type:"public-key",alg:-7},{type:"public-key",alg:-257}],
        authenticatorSelection:{authenticatorAttachment:"platform",userVerification:"required"},timeout:60000
      }}) as PublicKeyCredential|null;
      if(c)update({...config,credential:btoa(String.fromCharCode(...new Uint8Array(c.rawId)))});
    }catch{toast("Check your passphrase or device verification settings.");}
  }
  return <details className="card record"><summary>Privacy screen · {config?"On":"Off"}</summary>
    <p className="m">Locks after one minute away or when reopened. This hides the interface only. Local data and notifications remain accessible to the device. Save a backup and keep your passphrase safe. There is no reset inside the app.</p>
    {config&&<button className="btn" onClick={lock}>Lock now</button>}
    <label className="f">{config?"Current passphrase":"New passphrase (12+ characters)"}<input type="password" autoComplete="off" value={pass} onChange={e=>type(e.target.value)}/></label>
    {!config&&<label className="f">Repeat passphrase<input type="password" autoComplete="off" value={confirm} onChange={e=>repeat(e.target.value)}/></label>}
    <button className="btn q" onClick={()=>void save()}>{config?"Turn off lock":"Enable lock"}</button>
    {config&&canVerify()&&!config.credential&&<button className="btn q" onClick={()=>void register()}>Allow device verification</button>}
  </details>;
}
export function Privacy({children}:{children:ReactNode}){
  const [locked,set]=useState(()=>!!read()),[value,type]=useState(""),[error,fail]=useState(false);
  useEffect(()=>{
    let left=0,timer=0;
    const hide=()=>{if(read()){type("");set(true);}};
    const change=()=>{
      clearTimeout(timer);
      if(document.hidden){left=Date.now();timer=window.setTimeout(hide,60000);}
      else {if(left&&Date.now()-left>=60000)hide();left=0;}
    };
    const storage=(e:StorageEvent)=>{if(e.key===key)set(!!read());};
    addEventListener("storage",storage);addEventListener("upgrade-lock",hide);document.addEventListener("visibilitychange",change);
    return ()=>{clearTimeout(timer);removeEventListener("storage",storage);removeEventListener("upgrade-lock",hide);document.removeEventListener("visibilitychange",change);};
  },[]);
  if(!locked)return <>{children}</>;
  const config=read();
  async function unlock(device=false){
    try{
      if(!config)return;
      if(device&&config.credential){
        const response=await navigator.credentials.get({publicKey:{challenge:random(),userVerification:"required",allowCredentials:[{type:"public-key",id:Uint8Array.from(atob(config.credential),x=>x.charCodeAt(0))}]}}) as PublicKeyCredential|null;
        if(!response||btoa(String.fromCharCode(...new Uint8Array(response.rawId)))!==config.credential)throw Error();
      }else if(await unseal(config.check,value)!=="UpGrade")throw Error();
      type("");fail(false);set(false);
    }catch{fail(true);}
  }
  return <div className="welcome"><h1>UpGrade is locked</h1>
    <label className="f">Passphrase<input type="password" value={value} onChange={e=>type(e.target.value)} onKeyDown={e=>{if(e.key==="Enter")void unlock();}}/></label>
    <button className="btn" onClick={()=>void unlock()}>Unlock</button>
    {config?.credential&&canVerify()&&<button className="btn q" onClick={()=>void unlock(true)}>Use device verification</button>}
    {error&&<p role="alert">Could not unlock. Try again.</p>}</div>;
}