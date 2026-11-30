/*
  Lightweight in-memory fixed-window rate limiter (no extra dependency).

  NOTE: counters live in process memory. That is correct for a single
  instance deployment. If the API is scaled to multiple instances, move
  these counters to a shared store (e.g. Redis) so limits are global.
*/

const { errorResponse } = require("../utils/response");

const buckets = new Map();

const cleanupTimer = setInterval(() => {
  const now = Date.now();

  for (const [key, bucket] of buckets.entries()) {
    if (bucket.resetAt <= now) {
      buckets.delete(key);
    }
  }
}, 60 * 1000);

if (typeof cleanupTimer.unref === "function") {
  cleanupTimer.unref();
}

const hit = (key, windowMs) => {
  const now = Date.now();
  const bucket = buckets.get(key);

  if (!bucket || bucket.resetAt <= now) {
    const fresh = { count: 1, resetAt: now + windowMs };
    buckets.set(key, fresh);
    return fresh;
  }

  bucket.count += 1;
  return bucket;
};

const cleanMobileKey = (req) => {
  const value = String((req.body && req.body.mobileNumber) || "").trim();
  return value || null;
};

/*
  rateLimit({ name, windowMs, maxPerIp, maxPerMobile })
  Limits by client IP and (when present) by the mobile number in the body.
*/
const rateLimit = ({
  name,
  windowMs = 15 * 60 * 1000,
  maxPerIp = 30,
  maxPerMobile = 5,
  message = "Too many requests. Please wait a few minutes and try again."
}) => {
  return (req, res, next) => {
    const ip = req.ip || (req.socket && req.socket.remoteAddress) || "unknown";

    const ipBucket = hit(`${name}:ip:${ip}`, windowMs);

    let mobileBucket = null;
    const mobile = cleanMobileKey(req);

    if (mobile && maxPerMobile > 0) {
      mobileBucket = hit(`${name}:mobile:${mobile}`, windowMs);
    }

    const ipExceeded = ipBucket.count > maxPerIp;
    const mobileExceeded = mobileBucket && mobileBucket.count > maxPerMobile;

    if (ipExceeded || mobileExceeded) {
      const resetAt = Math.max(
        ipExceeded ? ipBucket.resetAt : 0,
        mobileExceeded ? mobileBucket.resetAt : 0
      );

      res.set("Retry-After", String(Math.ceil((resetAt - Date.now()) / 1000)));

      return errorResponse(res, message, null, 429);
    }

    next();
  };
};

module.exports = {
  rateLimit
};
