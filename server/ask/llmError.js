// The one error the AI clients raise. kind: minute | daily (rate limits, waitSec says how long) | http | json_output | config (the service has no key here).
export class LlmError extends Error {
  constructor(kind, message, waitSec = 0) { super(message); this.kind = kind; this.waitSec = waitSec; }
}
