import React, { useEffect, useRef, useState } from 'react';
type Directory = { getFileHandle: (name: string) => Promise<{ getFile: () => Promise<File> }> };
export function ExternalWatch({ onImport }: { onImport: (data: unknown) => Promise<number> }) {
  const [directory, setDirectory] = useState<Directory | null>(null);
  const [alias, setAlias] = useState('');
  const [status, setStatus] = useState('');
  const [running, setRunning] = useState(false);
  const [lastChecked, setLastChecked] = useState('');
  const latest = useRef(onImport); latest.current = onImport;
  const picker = (window as unknown as { showDirectoryPicker?: () => Promise<Directory> }).showDirectoryPicker;
  useEffect(() => {
    if (!directory || !running) return;
    let stopped = false, working = false, last: string | undefined;
    const tick = async () => {
      if (stopped || working) return;
      working = true;
      try {
        const f = await (await directory.getFileHandle('ledger-mt5-sync.json')).getFile();
        if (stopped) return;
        if (f.size > 262144) throw Error('Snapshot exceeds 256 KB.');
        if (Date.now() - f.lastModified > 120000) { setStatus('Snapshot is stale. Check that the MT5 watcher is running.'); return; }
        const raw = await f.text(); if (stopped) return;
        if (raw === last) { setLastChecked(new Date().toISOString()); setStatus('Snapshot current · no changes.'); return; }
        const records: unknown = JSON.parse(raw);
        if (!Array.isArray(records) || records.length > 500 || records.some(x => !x || x.source !== 'metatrader' || x.accountId !== alias.trim())) throw Error('Snapshot contains unexpected source or account alias.');
        const n = await latest.current(records); if (stopped) return;
        last = raw; setLastChecked(new Date().toISOString()); setStatus(`${n} new closed executions imported into Journal.`);
      } catch (e) { if (!stopped) setStatus(e instanceof Error ? e.message : String(e)); }
      finally { working = false; }
    };
    void tick(); const timer = window.setInterval(() => void tick(), 15000);
    return () => { stopped = true; window.clearInterval(timer); };
  }, [directory, running, alias]);
  return <section className="connections-watch">
    <p className="connections-copy">Run the supplied MT5 demo watcher on the same computer. Choose its output folder and enter the same account reference used by Commit. The snapshot is checked every 15 seconds while MetaTrader is selected on this page. Leaving this source or page stops the watcher. No broker credentials or orders are handled.</p>
    <details className="connections-more"><summary>Setup instructions</summary><p className="connections-copy">Open your signed-in MT5 demo terminal, install the MetaTrader5 Python package and run this command from the LEDGER source folder. Change the alias and folder as needed.</p><pre className="cx-m" style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>python tools/mt5_watch.py --account external-1 --folder ledger-sync</pre></details>
    <label className="connections-field">Account reference<input className="cx-input" disabled={running} value={alias} onChange={e=>{setAlias(e.target.value);setLastChecked('');}} placeholder="external-1"/></label>
    <div className="connections-actions"><button type="button" className="cx-pill" disabled={!picker || running} onClick={async()=>{try {setDirectory(await picker!.call(window));setLastChecked('');setStatus('Folder selected.');} catch(e){setStatus(e instanceof Error?e.message:String(e));}}}>{directory?'Change snapshot folder':'Select snapshot folder'}</button><button type="button" className="cx-btn" disabled={!running && (!directory || !alias.trim() || alias.includes(':') || alias.trim().length>150)} onClick={()=>{setStatus(running?'Automatic import stopped.':'Checking snapshot…');setRunning(!running);}}>{running?'Stop automatic import':'Start automatic import'}</button></div>
    {!picker && <p className="connections-copy">Folder access is unavailable in this browser. Use a supported desktop browser or import the snapshot JSON manually.</p>}
    <p role="status" className="connections-copy">{status}{lastChecked && ` Last successful check: ${new Date(lastChecked).toLocaleTimeString()}.`}</p>
  </section>;
}
