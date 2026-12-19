// Browser regression using the real composer and draft hook with a synthetic API.
// npm install --prefix <temp-dir> esbuild playwright
// AUGUST_BROWSER_QA=<temp-dir>/node_modules node tests/browser-draft.cjs
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const assert = require('node:assert/strict');
const packages = process.env.AUGUST_BROWSER_QA || path.join(os.tmpdir(), 'august-browser-qa/node_modules');
const { build } = require(path.join(packages, 'esbuild'));
const { chromium } = require(path.join(packages, 'playwright'));
const root = path.resolve(__dirname, '..');
(async () => {
  const result = await build({
    stdin: { contents: `import React, {useState} from 'react'; import {createRoot} from 'react-dom/client';
      import {WritingComposer} from './src/components/WritingComposer';
      import {useCloudDraft} from './src/lib/use-cloud-draft';
      import {DraftContext} from './src/components/CloudDraftProvider';
      const notify=()=>{};
      function App(){ const [away,setAway]=useState(false);
        const draft=useCloudDraft('synthetic-browser-user',notify);
        return <DraftContext.Provider value={draft}>
          <button onClick={()=>setAway(!away)}>{away ? "Back to journal" : "Leave journal route"}</button>{!away && <WritingComposer/>}
        </DraftContext.Provider>;
      } createRoot(document.getElementById('app')).render(<App/>);`, resolveDir: root, loader: 'tsx' },
    bundle: true, write: false, format: 'iife', jsx: 'automatic', tsconfig: path.join(root, 'tsconfig.json'),
    plugins: [{ name: 'synthetic-account', setup(build) {
      build.onResolve({ filter: /CloudDraftProvider$/ }, () => ({ path: 'draft-context', namespace: 'qa' }));
      build.onLoad({ filter: /.*/, namespace: 'qa' }, () => ({ contents: `import {createContext,useContext} from 'react'; export const DraftContext=createContext(null); export const useJournalDraft=()=>useContext(DraftContext);`, resolveDir: root, loader: 'js' }));
      build.onLoad({ filter: /\.module\.css$/ }, () => ({ contents: 'export default new Proxy({}, {get:(_,key)=>String(key)})', loader: 'js' }));
    } }],
  });
  const executablePath = process.env.AUGUST_BROWSER || ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(file => fs.existsSync(file));
  const browser = await chromium.launch({ headless: true, ...(executablePath ? {executablePath} : {}) });
  try {
    const context = await browser.newContext();
    let draft = null, version = 0, posts = 0;
    await context.route('https://august.test/**', async route => {
      const request = route.request();
      if (new URL(request.url()).pathname === '/api/draft') {
        const body = request.postDataJSON();
        if (request.method() === 'PUT') draft = { revision: String(++version), content: body.content, timezone: 'Asia/Kolkata', currentTime: new Date().toISOString(), status: 'editing' };
        if (request.method() === 'POST') { posts++; draft = {...draft, status: 'filed', receipt: {noteId:'qa-note', moments:1,tasks:0,reminders:0,events:0,calendarEvents:0}}; }
        return route.fulfill({ json: {draft} });
      }
      if (request.url().endsWith('/bundle.js')) return route.fulfill({ contentType:'text/javascript', body:result.outputFiles[0].text });
      return route.fulfill({ contentType:'text/html', body:'<html><body><div id="app"></div><script src="/bundle.js"></script></body></html>' });
    });
    const page = await context.newPage();
    await page.goto('https://august.test/');
    const entry = page.getByRole('textbox', {name:'Journal entry'});
    await page.getByRole('button',{name:'Focus mode',exact:true}).click();
    await entry.fill('A thought I am still writing.');
    await page.waitForFunction(() => document.body.textContent.includes('Saved to cloud'));
    // A real second tab plus the window blur event that used to file the entry.
    const other = await context.newPage(); await other.goto('https://august.test/other');
    await page.evaluate(() => { window.dispatchEvent(new Event('blur')); document.querySelector('textarea').blur(); });
    await page.waitForTimeout(3200);
    assert.equal(posts,0,'Switching tabs or leaving the textarea must not organize a draft.');
    await page.bringToFront();
    assert.equal(await entry.evaluate(node => node.readOnly),false);
    await entry.fill('A thought I am still writing. And another sentence.');
    await page.waitForFunction(() => document.body.textContent.includes('Saved to cloud'));
    await page.getByRole('button',{name:'Organize now',exact:true}).click();
    await page.waitForFunction(() => {const t=document.querySelector('textarea');return t && !t.readOnly && t.value===''});
    assert.equal(posts,1);

    await entry.fill('A separate entry for the next screen.');
    await page.waitForFunction(() => document.body.textContent.includes('Saved to cloud'));
    await page.getByRole('button',{name:'Leave journal route',exact:true}).evaluate(node=>node.click());
    await page.waitForTimeout(3200);
    assert.equal(posts,1,'Navigating away must not file an unfinished journal entry.');
    await page.getByRole('button',{name:'Back to journal',exact:true}).click();
    await page.getByRole('button',{name:'Exit focus mode',exact:true}).waitFor();
    assert.equal(await entry.inputValue(),'A separate entry for the next screen.');
    assert.equal(await entry.evaluate(node => node.readOnly),false);
    await entry.fill('A separate entry for the next screen. Still editing.');
    await page.getByRole('button',{name:'Organize now',exact:true}).click();
    await page.waitForFunction(() => {const t=document.querySelector('textarea');return t && !t.readOnly && t.value===''});
    assert.equal(posts,2);
    console.log('Passed: browser tab switching keeps writing editable; autosave, explicit organize, new entry and app navigation work.');
  } finally { await browser.close(); }
})().catch(error => {console.error(error); process.exitCode=1;});
