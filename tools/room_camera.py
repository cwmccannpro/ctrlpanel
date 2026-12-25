"""One video-only frame from the locally selected DirectShow camera."""
import asyncio
import base64
import subprocess


def snapshot(settings):
    frame = subprocess.run([
        settings['ffmpeg'], '-nostdin', '-hide_banner', '-loglevel', 'error',
        '-f', 'dshow', '-i', 'video=' + settings['device'], '-an',
        '-vf', 'scale=640:-2', '-frames:v', '1', '-c:v', 'mjpeg', '-q:v', '6',
        '-f', 'image2pipe', 'pipe:1',
    ], stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, timeout=8, check=True,
        creationflags=subprocess.CREATE_NO_WINDOW).stdout
    if not (frame.startswith(b'\xff\xd8') and frame.endswith(b'\xff\xd9') and len(frame) <= 132000):
        raise ValueError('Invalid webcam frame')
    return base64.b64encode(frame).decode('ascii')


async def send_snapshot(settings, request_id, api):
    try:
        jpeg = await asyncio.to_thread(snapshot, settings)
    except (OSError, subprocess.SubprocessError, ValueError, KeyError):
        jpeg = None
    await api('camera', {'id': request_id, 'jpeg': jpeg})
