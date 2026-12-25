const lifetime = 15_000;
const reply = (body, status = 200) => Response.json(body, { status, headers: { 'cache-control': 'private, no-store' } });

// A single short-lived capture per paired desktop. No persistent storage.
export class RoomCamera {
  clear() {
    clearTimeout(this.timer);
    this.pending = null;
  }

  async fetch(request) {
    const { action, id, jpeg } = await request.json();
    if (this.pending?.expires <= Date.now()) this.clear();
    const job = this.pending;
    if (action === 'poll') {
      if (!job || job.claimed) return reply({});
      job.claimed = true;
      return reply({ id: job.id });
    }
    if (action === 'request') {
      if (job) return reply({ error: 'Another camera request is in progress.' }, 409);
      this.pending = { id, expires: Date.now() + lifetime, claimed: false };
      this.timer = setTimeout(() => this.clear(), lifetime);
      return reply({});
    }
    if (!job || job.id !== id) return reply({ error: 'Camera request expired. Check the desktop bridge and try again.' }, 410);
    if (action === 'stop') {
      this.clear();
      return reply({});
    }
    if (action === 'upload' && job.claimed && !job.result) {
      job.result = jpeg ? { jpeg, receivedAt: Date.now() } : { error: 'The desktop could not capture an image. Check webcam access and close other camera apps.' };
      return reply({});
    }
    if (action === 'result') {
      if (!job.result) return reply({});
      this.clear();
      return reply(job.result, job.result.error ? 503 : 200);
    }
    return reply({ error: 'Invalid camera request.' }, 409);
  }
}

// Local Express uses the same state machine as the per-pair Worker object.
const local = new Map();
export function cameraRelay(binding, pairing, action, body = {}) {
  let target;
  if (binding) target = binding.get(binding.idFromName(pairing));
  else {
    if (!local.has(pairing)) local.set(pairing, new RoomCamera());
    target = local.get(pairing);
  }
  return target.fetch(new Request('https://camera.internal/', {
    method: 'POST', body: JSON.stringify({ ...body, action }),
  }));
}
