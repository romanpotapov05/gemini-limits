import { mock } from 'bun:test';
import { installGlobals } from './environment';

export const tokenPage = () => new Response('<script>{"SNlM0e":"test+token&="}</script>');
export const rpc = rows => new Response(JSON.stringify([
  ['wrb.fr', 'jSf9Qc', JSON.stringify([null, rows])],
]));

// Responses are consumed in order. Never fall through to a real network request.
export function queueFetch(...responses) {
  const fetch = mock(async () => {
    const next = responses.shift();
    if (!next) throw new Error('Unexpected request');
    if (next instanceof Error) throw next;
    return next;
  });
  installGlobals({ fetch });
  return fetch;
}
