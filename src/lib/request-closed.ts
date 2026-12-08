// The one answer to "is this request closed?", used by every screen and action.
// Closed is calculated, not stored: an admin closed it (closedAt is set), or
// its start time has come. There is no scheduled job. now is passed in so a
// test can pick the moment; callers pass new Date().
export type ClosableRequest = {
  startsAt: Date;
  closedAt: Date | null;
};

export function isRequestClosed(request: ClosableRequest, now: Date): boolean {
  if (request.closedAt !== null) return true;

  // At exactly the start time the request is closed (rule 24).
  return request.startsAt.getTime() <= now.getTime();
}
