// The reply to a request did not come in time. The request may still have been applied by the server, so a caller that
// must know whether a write landed has to ask the server again.
export class ReplyTimeoutError extends Error {}
