# Borgo

Borgo helps you decide where to live. Ask Claude to rank or compare cities and Borgo answers with an interactive chart in the chat: change what is ranked, re-weight your priorities, set what a nice day means to you, open a city's figures or the world map, and open the same view on [borgo.abcastor.com](https://borgo.abcastor.com/) when you want to go further.

It covers take-home pay after tax and the money left after rent for a salary you give, rent, climate and nice days a year, air quality, safety, life expectancy, and whether you may live and work there with your passports. Every figure carries its source, period and licence. A missing figure is left out of a city's score, never counted as zero. It answers for Borgo's 162 published cities.

**Not advice.** Borgo gives general information from public sources. It is not immigration, tax, legal or financial advice: check your own case with a qualified adviser or the official authority.

## The server

This plugin declares one remote server, in its manifest (`.claude-plugin/plugin.json`, `mcpServers`): `https://borgo.abcastor.com/mcp` (MCP over Streamable HTTP, no account, no sign-in). It runs on Borgo's own hosting; nothing runs on your machine and the plugin installs nothing.

## Tools

Ten tools only read:

| Tool | What it does |
|---|---|
| `compare_cities` | Compares cities for a person or household, weighted by what they value, with a verdict, scores, take-home pay, money left and who may live and work there |
| `rank_cities` | Ranks or filters cities by any metric, priority or overall score |
| `suggest_cities` | Suggests cities not yet considered that fit the same priorities, with their biggest reasons |
| `net_pay` | Take-home pay for a gross salary in a country or city, every tax line shown |
| `get_city` | One city's figures, each with source, period and licence |
| `search_cities` | Finds a city by name, alias or country |
| `community_figures` | Figures people report about a place on Borgo (rent, prices, pay, a rating) |
| `list_metrics_and_sources` | What the data holds: metrics, scoring lines, sources and licences |
| `list_sources` | The registry of sources, with licences and coverage |
| `methodology` | How scores, weights, missing data and the money model work |

Two tools write, and only after you approve the exact draft:

| Tool | What it does |
|---|---|
| `submit_figures` | Sends figures you give (your rent, prices, take-home pay) to Borgo's open community data |
| `remove_figures` | Deletes a submission you sent, using the removal code it returned |

## Privacy

Borgo needs no account and keeps nothing about you, except figures you choose to send with `submit_figures`: those are kept without your name, published as open data, and removable with the code you are given. Details: [privacy policy](https://borgo.abcastor.com/privacy/) and [terms](https://borgo.abcastor.com/terms/).

## Links

- Website: https://borgo.abcastor.com/
- Source: https://github.com/ABCastor/borgo (code Apache 2.0, data CC BY 4.0)
- Support: https://github.com/ABCastor/borgo/issues
