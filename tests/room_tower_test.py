import pathlib
import sys
import unittest
from unittest.mock import patch, call

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1] / 'tools'))
from room_tower import TowerSync, reports, tower_power

DEVICES = [{'id': 'a'}, {'id': 'b'}]


class TowerTests(unittest.TestCase):
    def test_unknown_and_removed_lights(self):
        self.assertIsNone(tower_power(DEVICES, {'a': {'color': '#ffffff'}}))
        self.assertIs(tower_power(DEVICES, {'a': {'power': False}, 'old': {'power': True}}), False)

    @patch('room_tower.set_tower')
    def test_partial_off_last_off_and_first_on(self, send):
        tower = TowerSync()
        states = {'a': {'power': True}, 'b': {'power': True}}
        tower.sync(DEVICES, states)
        states['a']['power'] = False
        tower.sync(DEVICES, states)
        states['b']['power'] = False
        tower.sync(DEVICES, states)
        states['a']['power'] = True
        tower.sync(DEVICES, states)
        self.assertEqual(send.call_args_list, [call(True), call(False), call(True)])

    @patch('room_tower.set_tower', side_effect=OSError)
    def test_unavailable_usb_is_isolated(self, send):
        tower = TowerSync()
        with self.assertLogs(level='WARNING'):
            for _ in range(2):
                tower.sync(DEVICES, {'a': {'power': True}})
        send.assert_called_once()
        self.assertIsNone(tower.applied)

    def test_only_static_effect_and_apply(self):
        for on in (False, True):
            mode, *effects, apply = reports(on)
            self.assertEqual(mode, bytes.fromhex('cc32') + bytes(62))
            self.assertEqual([e[1] for e in effects], [*range(32, 40), 144, 145, 146])
            for zone, effect in enumerate(effects):
                self.assertEqual(len(effect), 64)
                self.assertEqual(int.from_bytes(effect[2:4], 'little'), 1 << zone)
                self.assertEqual(effect[11:17].hex(), '01ff000000ff' if on else '010000000000')
            self.assertEqual(apply[:4].hex(), 'cc28ff07')
