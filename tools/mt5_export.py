"""Read-only MT5 demo history export. No credentials, orders, or network upload.
Docs: https://www.mql5.com/en/docs/python_metatrader5/mt5historydealsget_py
"""
import argparse
import json
import math
from datetime import datetime, timezone, timedelta
from pathlib import Path


def iso(ts):
    return datetime.fromtimestamp(ts, timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z")


def normalize_position(deals, account_alias, currency, buy, sell, entry_in, entry_out):
    """Support fully closed, one-direction positions: opening fills then reducing fills.
    Skip reversals, close-by, mixed symbols, increase-after-reduction, and other unsupported events.
    Volume is in broker lots, fees/funding signed, P&L includes deal-level commission/swap/fee.
    """
    if not deals:
        return None
    rows = sorted(deals, key=lambda d: (d.time_msc, d.ticket))
    if len({d.ticket for d in rows}) != len(rows):
        return None
    first = rows[0]
    if first.type not in (buy, sell) or first.entry != entry_in or not first.position_id or not first.symbol:
        return None
    opening, closing = [], []
    for d in rows:
        if d.position_id != first.position_id or d.symbol != first.symbol or d.type not in (buy, sell):
            return None
        if not all(math.isfinite(float(v)) for v in (d.volume, d.price, d.profit, d.commission, d.swap, d.fee)) or d.volume <= 0 or d.price <= 0:
            return None
        if d.entry == entry_in and d.type == first.type and not closing:
            opening.append(d)
        elif d.entry == entry_out and d.type != first.type:
            closing.append(d)
        else:
            return None
    if not opening or not closing:
        return None
    vol = math.fsum(d.volume for d in opening)
    if not math.isclose(vol, math.fsum(d.volume for d in closing), rel_tol=1e-9, abs_tol=1e-9):
        return None
    fees = math.fsum(d.commission + d.fee for d in rows)
    funding = math.fsum(d.swap for d in rows)
    pnl = math.fsum(d.profit for d in rows) + fees + funding
    return dict(id=str(first.position_id), source="metatrader", accountId=account_alias,
                market=first.symbol.upper(), side="long" if first.type == buy else "short",
                openedAt=iso(opening[0].time_msc / 1000), closedAt=iso(closing[-1].time_msc / 1000),
                entry=math.fsum(d.volume*d.price for d in opening)/vol,
                exit=math.fsum(d.volume*d.price for d in closing)/vol,
                size=vol, pnl=pnl, fees=fees, funding=funding, currency=currency,
                reference=f"MT5 position {first.position_id}")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--account', required=True, help='Same private account alias used in LEDGER Commit')
    parser.add_argument('--days', type=int, default=7)
    parser.add_argument('--out', default='ledger-mt5.json')
    args = parser.parse_args()
    if not args.account.strip() or len(args.account.strip()) > 150 or ':' in args.account or not 1 <= args.days <= 90:
        parser.error('Account alias must be 1–150 characters without colons; days 1–90')
    import MetaTrader5 as mt5
    if not mt5.initialize():
        raise SystemExit('Cannot initialize local MT5 terminal. Open and sign in to a demo terminal first.')
    try:
        account = mt5.account_info()
        if account is None or account.trade_mode != mt5.ACCOUNT_TRADE_MODE_DEMO:
            raise SystemExit('This preview exports demo accounts only.')
        now = datetime.now(timezone.utc)
        start = now - timedelta(days=args.days)
        recent = mt5.history_deals_get(start, now)
        positions = mt5.positions_get()
        if recent is None or positions is None:
            raise SystemExit('Could not read complete terminal history; no file written.')
        active_ids = {p.identifier for p in positions}
        ids = sorted({d.position_id for d in recent if d.position_id and d.entry == mt5.DEAL_ENTRY_OUT and d.type in (mt5.DEAL_TYPE_BUY, mt5.DEAL_TYPE_SELL)})
        if len(ids) > 500:
            raise SystemExit('Too many candidate positions; reduce --days.')
        result, skipped = [], 0
        for pid in ids:
            if pid in active_ids:
                skipped += 1
                continue
            history = mt5.history_deals_get(position=pid)
            if history is None:
                raise SystemExit('History lookup failed; no file written.')
            row = normalize_position(history, args.account.strip(), account.currency, mt5.DEAL_TYPE_BUY, mt5.DEAL_TYPE_SELL, mt5.DEAL_ENTRY_IN, mt5.DEAL_ENTRY_OUT)
            if row is None:
                skipped += 1
                continue
            if datetime.fromisoformat(row['closedAt'].replace('Z','+00:00')) >= start:
                result.append(row)
        current = mt5.account_info()
        active = mt5.positions_get()
        if current is None or current.login != account.login or current.server != account.server or active is None:
            raise SystemExit('Terminal account changed or became unavailable; no file written.')
        current_open = {p.identifier for p in active}
        result = [r for r in result if int(r['id']) not in current_open]
        output = Path(args.out)
        with output.open('x', encoding='utf-8') as f:
            json.dump(result, f, indent=2, allow_nan=False)
        print(f'Exported {len(result)} closed positions; skipped {skipped} open or unsupported positions. Review before importing: {output}')
        print('No account login, password, wallet key, or order request was exported. History remains user-reported in LEDGER.')
    finally:
        mt5.shutdown()


if __name__ == '__main__':
    main()
