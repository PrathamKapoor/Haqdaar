import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { existsSync, readFileSync, renameSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { serialize, deserialize } from 'node:v8';

const header=Buffer.from('HAQDAAR-LOCAL-1\n');
const sizeLimit=16*1024*1024;

export function openStateStore(file,keyHex){
  if(!file && !keyHex) return null;
  if(!file || !/^[0-9a-f]{64}$/i.test(keyHex??'')) throw new Error('Local state requires a path and a 32-byte hex key');
  const key=Buffer.from(keyHex,'hex');
  return {
    read(){
      if(!existsSync(file)) return null;
      if(statSync(file).size>sizeLimit) throw new Error('Local state exceeds size limit');
      const bytes=readFileSync(file);
      if(bytes.length<header.length+28 || !bytes.subarray(0,header.length).equals(header)) throw new Error('Local state format invalid');
      const offset=header.length;
      const decipher=createDecipheriv('aes-256-gcm',key,bytes.subarray(offset,offset+12));
      decipher.setAAD(header);
      decipher.setAuthTag(bytes.subarray(offset+12,offset+28));
      return deserialize(Buffer.concat([decipher.update(bytes.subarray(offset+28)),decipher.final()]));
    },
    write(state){
      const iv=randomBytes(12);
      const cipher=createCipheriv('aes-256-gcm',key,iv);
      cipher.setAAD(header);
      const payload=Buffer.concat([cipher.update(serialize(state)),cipher.final()]);
      const bytes=Buffer.concat([header,iv,cipher.getAuthTag(),payload]);
      if(bytes.length>sizeLimit) throw new Error('Local state exceeds size limit');
      const temporary=file+'.'+randomBytes(8).toString('hex')+'.tmp';
      try{
        writeFileSync(temporary,bytes,{flag:'wx',mode:0o600,flush:true});
        renameSync(temporary,file);
      }catch(error){
        if(existsSync(temporary)) unlinkSync(temporary);
        throw error;
      }
    }
  };
}
