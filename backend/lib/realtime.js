// In-process publish/subscribe for server-sent events. One process serves all clients.
const subscribers = new Map();

function subscribe(userId, res) {
  if (!subscribers.has(userId)) subscribers.set(userId, new Set());
  subscribers.get(userId).add(res);
}

function unsubscribe(userId, res) {
  const set = subscribers.get(userId);
  if (!set) return;
  set.delete(res);
  if (set.size === 0) subscribers.delete(userId);
}

function publish(userId, event, data) {
  const set = subscribers.get(userId);
  if (!set) return;
  const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
  set.forEach((res) => res.write(payload));
}

function connectionCount() {
  let total = 0;
  subscribers.forEach((set) => { total += set.size; });
  return total;
}

module.exports = { subscribe, unsubscribe, publish, connectionCount };
