const redis = require('./redis');

// express-rate-limit Store backed by the shared Redis connection. Each limiter
// gets a unique prefix while all instances share the same counters.
class RedisRateLimitStore {
  constructor(name) {
    this.prefix = `torkk:rate-limit:${name}:`;
  }

  init(options) {
    this.windowMs = options.windowMs;
  }

  keyFor(key) {
    return `${this.prefix}${key}`;
  }

  increment(key) {
    return redis.incrementRateLimit(this.keyFor(key), this.windowMs);
  }

  get(key) {
    return redis.getRateLimit(this.keyFor(key));
  }

  decrement(key) {
    return redis.decrementRateLimit(this.keyFor(key));
  }

  resetKey(key) {
    return redis.resetRateLimit(this.keyFor(key));
  }
}

module.exports = RedisRateLimitStore;
