/** Exercise npm start with scripting disabled and save representative browser captures. */
import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync} from 'node:fs'
import {compile,renderSvg} from 'relay-diagrams'
import {cases,value} from '../../tests/fixtures.mjs'

const browser=await chromium.launch()
const page=await browser.newPage({javaScriptEnabled:false,viewport:{width:1120,height:840}})
const errors=[]
page.on('pageerror',error=>errors.push(error.message))
const url='http://localhost:4321/'
try{
  await page.goto(url)
  await page.getByRole('link',{name:/Next/i}).click()
  const download=page.waitForEvent('download')
  await page.getByRole('link',{name:/Save SVG/}).click()
  const file=await download
  const expected=value(renderSvg(value(await compile(cases.rr)),{step:'next'}))
  assert.equal(readFileSync(await file.path(),'utf8'),expected)
  await page.getByRole('link',{name:'Foreman'}).click()
  await page.getByRole('link',{name:'Article'}).click()
  assert.match(await page.locator('figcaption').innerText(),/Question held/)
  const links=['rr','foreman','checkout','billing','plain-billing','plain-checkout','podcast','platform','platform-orders','platform-orders-payclient']
  for(const width of [1120,360]){
    await page.setViewportSize({width,height:width===360?640:840})
    for(const key of links){
      const res=await page.goto(url+'?case='+key)
      assert.equal(res.status(),200)
      const img=page.locator('.sheet img')
      await img.evaluate(el=>el.decode())
      const source=await img.evaluate(el=>el.currentSrc)
      assert.equal(new URL(source).searchParams.get('layout'),width===360?'compact':'wide')
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width)
      await page.locator('.sheet').screenshot({path:'evidence/016/'+key+'-'+width+'.png'})
    }
    await page.goto(url+'?case=rr&article=1')
    await page.screenshot({path:'evidence/016/article-'+width+'.png'})
    assert.equal(await page.locator('svg:visible').getAttribute('data-layout'),width===360?'compact':'wide')
  }
  assert.deepEqual(errors,[])
  const story={}
  for(const key of ['checkout','foreman','rr','billing','shop']){
    const scene=value(await compile(cases[key]))
    story[key]={timeline:scene.story.steps.map(({id,start,settleAt,end})=>({id,start,settleAt,end})),transcript:scene.transcript}
  }
  writeFileSync('evidence/012/stories.json',JSON.stringify(story,null,2)+'\n')
  console.log('20 stills, two article widths and matching SVG download')
}finally{await browser.close()}
