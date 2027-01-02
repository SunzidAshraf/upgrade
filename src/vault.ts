// A separate salt and nonce for each password-protected file.
const encode=(bytes:Uint8Array)=>{
  let s="";
  for(let i=0;i<bytes.length;i+=16384)s+=String.fromCharCode(...bytes.subarray(i,i+16384));
  return btoa(s);
};
const decode=(s:string)=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
const utf=new TextEncoder();
async function derive(password:string,salt:Uint8Array<ArrayBuffer>) {
  const key=await crypto.subtle.importKey("raw",utf.encode(password),"PBKDF2",false,["deriveKey"]);
  return crypto.subtle.deriveKey({name:"PBKDF2",hash:"SHA-256",salt,iterations:600000},key,{name:"AES-GCM",length:256},false,["encrypt","decrypt"]);
}
export async function seal(json:string,password:string){
  const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12));
  const encrypted=await crypto.subtle.encrypt({name:"AES-GCM",iv},await derive(password,salt),utf.encode(json));
  return JSON.stringify({format:"UpGrade encrypted 1",salt:encode(salt),iv:encode(iv),content:encode(new Uint8Array(encrypted))});
}
export async function unseal(text:string,password:string){
  const {format,salt,iv,content}=JSON.parse(text);
  if(format!=="UpGrade encrypted 1"||decode(iv).length!==12||decode(salt).length!==16)throw Error("Unknown format");
  const data=await crypto.subtle.decrypt({name:"AES-GCM",iv:decode(iv)},await derive(password,decode(salt)),decode(content));
  return new TextDecoder().decode(data);
}