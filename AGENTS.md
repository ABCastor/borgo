# Working on Borgo

Borgo compares cities using the household, salary and priorities a person supplies. The website, command line and assistant tools share the scoring code in `src/core` and the tax models in `src/tax`.

## Answering questions

Connect to https://borgo.abcastor.com/mcp over Streamable HTTP. No key or installation is required. Start with `search_cities`. Use `compare_cities` for a shortlist and `rank_cities` to search the published set. For a place outside it, use the [web app](https://borgo.abcastor.com/).

Give the source, period and geographic level for each figure. Say when a cost is missing. A right someone already holds differs from a route they could apply for. Keep personal inputs in the browser when the person wants them to stay on their device. Ask for explicit approval of the exact change before using `submit_figures` or `remove_figures`.

See the [tool guide](docs/agents.md) and [site index](https://borgo.abcastor.com/llms.txt).

## Making changes

Use Node.js 22.13 or newer with TypeScript support. Run `npm ci`, then `npm run check`, `npm test` and `npm run build`. Edit the source in `scripts/prerender.ts` for generated site guides. Keep missing data distinct from zero and preserve source licences. See [Contributing](CONTRIBUTING.md) for data corrections.
