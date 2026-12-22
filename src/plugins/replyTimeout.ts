// The server may still have applied the request, so ask it again when it matters whether a write landed.
export class ReplyTimeoutError extends Error {}
