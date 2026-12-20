"""Mirror acknowledged room power to the Gigabyte IT5711 lighting headers."""
import logging
import time


def tower_power(devices, states):
    powers = [states.get(device['id'], {}).get('power') for device in devices]
    if any(power is True for power in powers):
        return True
    # Never let a light that has never responded block All off.
    return False if any(power is False for power in powers) else None


def reports(on):
    # IT5711 RGB Fusion static effect, all 11 lighting zones, then apply.
    # Volatile only. No calibration, flash, fan or speed commands.
    # Switch addressable headers from streaming to built-in effects first.
    yield bytes.fromhex('cc 32 00').ljust(64, b'\0')
    effect = bytearray(64)
    effect[0] = 0xcc
    effect[11] = 1
    if on:
        effect[12] = 255  # brightness
        effect[16] = 255  # red (BGR)
    for zone, register in enumerate((*range(0x20, 0x28), 0x90, 0x91, 0x92)):
        effect[1] = register
        effect[2:4] = (1 << zone).to_bytes(2, 'little')
        yield bytes(effect)
    yield bytes.fromhex('cc 28 ff 07').ljust(64, b'\0')


def set_tower(on):
    import hid
    paths = [i['path'] for i in hid.enumerate(0x048D, 0x5711)
             if i['interface_number'] == 1 and i['usage_page'] == 0xFF89 and i['usage'] == 0xCC]
    if len(paths) != 1:
        raise OSError('Expected one IT5711 lighting interface')
    device = hid.device()
    device.open_path(paths[0])
    try:
        for packet in reports(on):
            if device.send_feature_report(packet) != len(packet):
                raise OSError('Lighting report failed')
            if packet[1] == 0x32:
                time.sleep(0.05)
    finally:
        device.close()


class TowerSync:
    def __init__(self):
        self.applied = None
        self.retry_at = 0

    def sync(self, devices, states):
        on = tower_power(devices, states)
        if on is None or on == self.applied or time.monotonic() < self.retry_at:
            return
        try:
            set_tower(on)
        except Exception as exc:
            self.retry_at = time.monotonic() + 30
            self.applied = None
            logging.warning('Tower lighting unavailable (%s)', type(exc).__name__)
        else:
            self.applied = on
            logging.info('Tower lighting sent: %s', 'red' if on else 'off')
