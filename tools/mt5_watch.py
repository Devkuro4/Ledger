"""Read-only periodic MT5 DEMO snapshot. Run beside mt5_export.py; no network upload."""
import argparse, json, os, time
from datetime import datetime, timezone, timedelta
from pathlib import Path
from mt5_export import normalize_position

def snapshot(mt5, pin, alias, days):
    account = mt5.account_info()
    if account is None or (account.login, account.server) != pin or account.trade_mode != mt5.ACCOUNT_TRADE_MODE_DEMO:
        raise RuntimeError('Demo account changed; stop and reconnect deliberately.')
    now = datetime.now(timezone.utc); start = now-timedelta(days=days)
    deals=mt5.history_deals_get(start,now); active=mt5.positions_get()
    if deals is None or active is None: raise RuntimeError('Incomplete MT5 history.')
    opened={p.identifier for p in active}
    ids={d.position_id for d in deals if d.position_id and d.entry==mt5.DEAL_ENTRY_OUT and d.type in (mt5.DEAL_TYPE_BUY,mt5.DEAL_TYPE_SELL)}-opened
    if len(ids)>500: raise RuntimeError('Too many positions; use shorter window.')
    rows=[]
    for pid in sorted(ids):
        history=mt5.history_deals_get(position=pid)
        if history is None: raise RuntimeError('Incomplete position history.')
        row=normalize_position(history,alias,account.currency,mt5.DEAL_TYPE_BUY,mt5.DEAL_TYPE_SELL,mt5.DEAL_ENTRY_IN,mt5.DEAL_ENTRY_OUT)
        if row and datetime.fromisoformat(row['closedAt'].replace('Z','+00:00'))>=start: rows.append(row)
    current=mt5.account_info(); active=mt5.positions_get()
    if current is None or (current.login,current.server)!=pin or current.trade_mode!=mt5.ACCOUNT_TRADE_MODE_DEMO or active is None: raise RuntimeError('Account changed during snapshot.')
    still_open={p.identifier for p in active}
    return [r for r in rows if int(r['id']) not in still_open]

def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('--account',required=True);p.add_argument('--folder',required=True);p.add_argument('--days',type=int,default=7);p.add_argument('--interval',type=int,default=30);a=p.parse_args()
    alias=a.account.strip()
    if not alias or ':' in alias or len(alias)>150 or not 1<=a.days<=90 or not 15<=a.interval<=90:p.error('Invalid alias, history window or interval.')
    import MetaTrader5 as mt5
    if not mt5.initialize():raise SystemExit('Open a signed-in MT5 demo terminal.')
    folder=Path(a.folder);folder.mkdir(parents=True,exist_ok=True);out=folder/'ledger-mt5-sync.json';tmp=folder/'ledger-mt5-sync.tmp'
    try:
        account=mt5.account_info()
        if account is None or account.trade_mode!=mt5.ACCOUNT_TRADE_MODE_DEMO:raise SystemExit('Demo accounts only.')
        pin=(account.login,account.server)
        while True:
            rows=snapshot(mt5,pin,alias,a.days);data=json.dumps(rows,allow_nan=False)
            if len(data.encode())>262144:raise RuntimeError('Snapshot too large; shorten history window.')
            tmp.write_text(data,encoding='utf-8');os.replace(tmp,out);print(f'{len(rows)} closed positions exported.',flush=True);time.sleep(a.interval)
    except KeyboardInterrupt:pass
    finally:
        mt5.shutdown()
        if tmp.exists():tmp.unlink()
if __name__=='__main__':main()
