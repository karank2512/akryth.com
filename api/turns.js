import { screenHandler } from './_lib.mjs';

// POST /v1/turns - single-turn screening of a user message (any history in the body is ignored).
export default screenHandler('turn');
