import {chromium} from 'playwright-core'
import {readFileSync} from 'node:fs'
import {examples} from '../../../../scripts/demo/examples.mjs'
const browser=await chromium.launch()
try {
const p=await browser.newPage()
p.setDefaultTimeout(6500)
p.on('pageerror',e=>console.log(e.message))
p.on('dialog',async d=>{console.log('dialog',d.message());await d.accept()})
const url='http://localhost:4387/relay/'
const large=('~~~mermaid\n'+'flowchart LR\n a --> b\n %%@relay 1\n %% '.padEnd(32768,'x')+'\n~~~\n\n').repeat(50)
const drop=async text=>p.evaluate(text=>{
 const dataTransfer=new DataTransfer()
 dataTransfer.items.add(new File([text??new Uint8Array([255])],'large.md'))
 window.dispatchEvent(new DragEvent('drop',{dataTransfer}))
},text)
console.log(browser.version())
await p.goto(url+'#playground')
await p.locator('[data-pg=status][data-state=ready]').waitFor()
await p.evaluate(()=>{
 const post=Worker.prototype.postMessage
 Worker.prototype.postMessage=function(...a){window.latest=this;return post.apply(this,a)}
 document.querySelector('#article').addEventListener('relay-progress',()=>latest.dispatchEvent(new ErrorEvent('error')),{once:true})
})
await drop(large)
await p.getByText(/Local diagram rendering failed/).waitFor()
console.log('first failure',await p.locator('#read').innerText())
for(const method of ['picker','drop']){
 await p.goto(url+'?'+method+'#read')
 await p.locator('.read-source button').nth(1).click()
 const input=p.getByLabel('Diagram source')
 await p.locator('[data-pg=status][data-state=ready]').waitFor()
 const i=(await input.inputValue()).indexOf('Mailer')
 await input.evaluate((e,i)=>e.setSelectionRange(i,i+6),i)
 if(method==='picker'){
 const chooser=p.waitForEvent('filechooser')
 await p.locator('#open').click()
 await (await chooser).setFiles({name:'large.md',mimeType:'text/markdown',buffer:Buffer.from(large)})
 }else await drop(large)
 console.log(method,await p.locator('#notice-text').innerText())
 await input.focus(); await p.keyboard.type('Courier')
 await p.waitForTimeout(1500)
 console.log(await p.locator('#notice-text').innerText(),p.url(),await input.inputValue().then(t=>t.includes('[Courier]')))
 await p.locator('[data-pg=apply]').click()
 const download=p.waitForEvent('download')
 await p.locator('#download').click()
 const file=await download
 console.log(file.suggestedFilename(),readFileSync(await file.path(),'utf8')===readFileSync('../../../../Examples/relay-walkthrough.md','utf8').replace('[Mailer]','[Courier]'))
}
for(const width of [360,1120]){
 await p.setViewportSize({width,height:640})
 await p.selectOption('#examples','shop')
 await p.getByText('Shop.md',{exact:true}).waitFor()
 await p.locator('.read-source').waitFor()
 await p.evaluate(()=>scrollTo(0,565))
 await drop(null)
 await p.getByText(/not UTF-8/).waitFor()
 await p.getByRole('button',{name:'Explore Payments',exact:true}).first().click()
 await p.waitForTimeout(650)
 await p.screenshot({path:'notice-'+width+'.png'})
 await p.locator('#dismiss').click()
 await p.selectOption('#examples','walkthrough')
 await p.locator('.read-source').nth(2).waitFor()
}
for(const width of [320,360]){
 await p.setViewportSize({width,height:1400})
 await drop(examples.podcast+'\n\n'+examples.transfer)
 await p.getByText('Subscribers',{exact:true}).first().waitFor({state:'attached'})
 await p.waitForTimeout(400)
 await p.screenshot({path:'compact-'+width+'.png'})
}
}finally{await browser.close()}
