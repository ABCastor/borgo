// How a ranking names what it covers. Borgo ranks the cities in its data so far, and any other real place can be
// fetched on demand: the words never call the list "known cities", which read as "Borgo is not the world".
export const ON_DEMAND = "Any other real place can be fetched on demand (Add any city in the Borgo app, or fetch_city on Borgo's local server) and then ranks the same way.";

/** "Showing 20 of the 57 cities ranked so far (...)". */
export const coverageLine = (c: { known: number; candidates: number; matched: number; returned: number; missing: number; filterUnknown: number }) =>
  `Showing ${c.returned} of the ${c.known} cities ranked so far (${c.matched} match from ${c.candidates} candidates; ${c.missing} without this figure yet; ${c.filterUnknown} waiting on a figure a filter needs).`;
