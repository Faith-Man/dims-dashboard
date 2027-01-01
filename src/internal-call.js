// Marks a call made inside this Worker. It is a code value, never a header or body field, so no request can carry it.
export const INTERNAL = Symbol('dims-internal-call');
