import { randomUUID } from 'node:crypto';
import { mkdir,writeFile,unlink } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
export const avatarDir=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../../../private_uploads/avatars');
export function avatarBuffer(data){
 if(typeof data!=='string'||data.length>550000||!/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(data))return null;
 const b=Buffer.from(data.slice('data:image/jpeg;base64,'.length),'base64');
 return b.length>=100&&b.length<=250000&&b[0]===255&&b[1]===216&&b[2]===255&&b[b.length-2]===255&&b[b.length-1]===217?b:null;
}
export async function saveAvatar(buffer){const name=randomUUID()+'.jpg';await mkdir(avatarDir,{recursive:true,mode:0o700});await writeFile(path.join(avatarDir,name),buffer,{flag:'wx',mode:0o600});return name;}
export async function discardAvatar(name){if(/^[0-9a-f-]{36}\.jpg$/.test(name||''))await unlink(path.join(avatarDir,name)).catch(()=>{});}
