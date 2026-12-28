"""Mirror the most recently acknowledged active room light to named OpenRGB devices."""
import logging
import math
import time


def room_rgb(devices, states):
    known = [states[item['id']] for item in devices if item['id'] in states]
    active = [state for state in known if state.get('power') is not False
              and (state.get('power') or state.get('color') or state.get('temperature'))]
    if not active:
        return (0, 0, 0) if any(s.get('power') is False for s in known) else None
    state = max(active, key=lambda s: s.get('sent_at', ''))
    if state.get('mode') == 'white' or ('temperature' in state and 'color' not in state):
        # Approximate the supported 2700–6500 K whites on RGB LEDs.
        t = state['temperature'] / 100
        channels = (255, 99.4708 * math.log(t) - 161.1196,
                    138.5177 * math.log(t - 10) - 305.0448)
    else:
        color = state.get('color', '#ffffff')
        channels = [int(color[i:i+2], 16) for i in (1, 3, 5)]
    return tuple(round(max(0, min(255, ch)) * state.get('brightness', 100) / 100)
                 for ch in channels)


class PeripheralSync:
    def __init__(self, names):
        self.names = set(names)
        self.applied = None
        self.check_at = 0
        self.retry_at = 0

    def sync(self, devices, states):
        rgb = room_rgb(devices, states)
        now = time.monotonic()
        if rgb is None or now < self.retry_at or (rgb == self.applied and now < self.check_at):
            return
        client = None
        try:
            from openrgb import OpenRGBClient
            from openrgb.utils import ModeColors, RGBColor
            client = OpenRGBClient('127.0.0.1', 6742, name='CTRLpanel Room Control')
            wanted = RGBColor(*rgb)
            found = set()
            for device in client.devices:
                if device.type.name not in ('KEYBOARD', 'MOUSE') or device.name not in self.names:
                    continue
                if device.modes[device.active_mode].name != 'Static':
                    device.set_mode('Static')
                mode = device.modes[device.active_mode]
                colors = mode.colors if mode.color_mode == ModeColors.MODE_SPECIFIC else device.colors
                if rgb != self.applied or not colors or any(c != wanted for c in colors):
                    device.set_color(wanted)
                found.add(device.name)
            if found != self.names:
                raise OSError('Waiting for configured devices')
            if self.applied != rgb:
                logging.info('Peripheral lighting sent: #%02x%02x%02x', *rgb)
            self.applied = rgb
            self.check_at = now + 60
        except Exception as exc:
            self.retry_at = now + 30
            logging.warning('Peripheral lighting unavailable (%s)', type(exc).__name__)
        finally:
            if client:
                client.disconnect()
