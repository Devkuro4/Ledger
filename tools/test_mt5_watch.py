import unittest
from types import SimpleNamespace as NS
from datetime import datetime,timezone
from mt5_watch import snapshot
class Fake:
    ACCOUNT_TRADE_MODE_DEMO=0;DEAL_ENTRY_OUT=1;DEAL_ENTRY_IN=0;DEAL_TYPE_BUY=0;DEAL_TYPE_SELL=1
    def __init__(self):
        self.account=NS(login=123,server='demo',trade_mode=0,currency='USD');self.open=[]
        now=int(datetime.now(timezone.utc).timestamp()*1000)
        def deal(ticket,side,entry,price):return NS(ticket=ticket,time_msc=now-1000+ticket,position_id=42,symbol='EURUSD',type=side,entry=entry,volume=1,price=price,profit=10 if entry else 0,commission=0,swap=0,fee=0)
        self.deals=[deal(1,0,0,1.1),deal(2,1,1,1.2)]
    def account_info(self):return self.account
    def positions_get(self):return self.open
    def history_deals_get(self,*args,**kwargs):return self.deals
class WatchTests(unittest.TestCase):
    def test_read_only_closed_snapshot(self):
        m=Fake();rows=snapshot(m,(123,'demo'),'private-alias',7);self.assertEqual(len(rows),1);self.assertEqual(rows[0]['id'],'42');self.assertEqual(rows[0]['accountId'],'private-alias');self.assertNotIn('login',rows[0]);self.assertEqual(rows[0]['pnl'],10)
    def test_open_positions_excluded(self):
        m=Fake();m.open=[NS(identifier=42)];self.assertEqual(snapshot(m,(123,'demo'),'a',7),[])
    def test_changed_account_rejected(self):
        m=Fake();m.account.login=456;self.assertRaises(RuntimeError,snapshot,m,(123,'demo'),'a',7)
    def test_real_account_rejected(self):
        m=Fake();m.account.trade_mode=2;self.assertRaises(RuntimeError,snapshot,m,(123,'demo'),'a',7)
    def test_incomplete_read_rejected(self):
        m=Fake();m.deals=None;self.assertRaises(RuntimeError,snapshot,m,(123,'demo'),'a',7)
if __name__=='__main__':unittest.main()
