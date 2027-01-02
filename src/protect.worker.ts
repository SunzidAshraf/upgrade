import {seal,unseal} from "./vault";
import {readBackup} from "./store";
self.onmessage=async ({data:{text,password}})=>{
  try{
    readBackup(text);
    const encrypted=await seal(text,password);
    self.postMessage(await unseal(encrypted,password)===text?encrypted:null);
  }catch{self.postMessage(null)}
};
