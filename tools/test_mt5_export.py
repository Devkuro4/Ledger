import unittest
from types import SimpleNamespace
from mt5_export import normalize_position

def deal(ticket,kind,entry,volume,price,profit=0,fee=0):
    return SimpleNamespace(ticket=ticket,time_msc=1760000000000+ticket*1000,position_id=42,symbol='EURUSD',type=kind,entry=entry,volume=volume,price=price,profit=profit,commission=fee,swap=0,fee=0)
class ExportTests(unittest.TestCase):
    def test_partial_closes_weighted(self):
        rows=[deal(1,0,0,1,1.1,fee=-1),deal(2,1,1,.25,1.2,profit=10),deal(3,1,1,.75,1.4,profit=30,fee=-2)]
        r=normalize_position(rows,'demo','USD',0,1,0,1)
        self.assertAlmostEqual(r['exit'],1.35)
        self.assertEqual(r['pnl'],37)
        self.assertEqual(r['fees'],-3)
        self.assertNotIn('leverage',r)
    def test_open_or_reversal_rejected(self):
        self.assertIsNone(normalize_position([deal(1,0,0,1,1.1),deal(2,1,1,.25,1.2)],'demo','USD',0,1,0,1))
        self.assertIsNone(normalize_position([deal(1,0,0,1,1.1),deal(2,1,2,1.25,1.2)],'demo','USD',0,1,0,1))
    def test_short(self):
        r=normalize_position([deal(1,1,0,1,1.2),deal(2,0,1,1,1.1,profit=5)],'demo','USD',0,1,0,1)
        self.assertEqual(r['side'],'short');self.assertEqual(r['pnl'],5)
if __name__=='__main__':unittest.main()
