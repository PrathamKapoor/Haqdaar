import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';

export async function extractFixture(executable=process.env.TESSERACT_BIN || 'tesseract',fixture='death-india-v1'){
  const file={'death-v1':'death-v1.png','death-india-v1':'death-india-v1.png','low-quality':'death-low-quality.png'}[fixture];
  if (!file) throw new RangeError('Unsupported synthetic fixture');
  const path=fileURLToPath(new URL('./fixtures/'+file,import.meta.url));
  const digest=createHash('sha256').update(await readFile(path)).digest('hex');
  const source={revision:fixture,page:1,sha256:digest,language:'eng'};
  try{
    const {stdout}=await promisify(execFile)(executable,[path,'stdout','-l','eng','--psm','6','tsv'],{timeout:8000,maxBuffer:1024*1024,windowsHide:true});
    const words=stdout.trim().split(/\r?\n/).slice(1).map(line=>line.split('\t')).filter(c=>c[0]==='5' && c[11]?.trim()).map(c=>({text:c[11],box:c.slice(6,10).map(Number),confidence:Number(c[10])/100}));
    return {...source,state:words.some(word=>word.confidence >= 0.6)?'needs-review':'manual',words};
  }catch{
    return {...source,state:'manual',reason:'OCR unavailable. Review the original fixture.',words:[]};
  }
}
if(process.argv[1] && fileURLToPath(import.meta.url)===process.argv[1]) console.log(JSON.stringify(await extractFixture(),null,2));
