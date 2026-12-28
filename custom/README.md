# PureFusion USA EPG

USA-only XMLTV guide for PureFusionIPTV and IPTVEditor. The lineup is `custom/usa.channels.xml`. The scrapers stay in the upstream iptv-org/epg tree.

## Raw guide links

Paste the gzip URL into PureFusionIPTV as an XMLTV source, and into IPTVEditor as an External EPG Source.

- Gzip guide: https://eliminater74.github.io/PureFusionIPTV-EPG/guide.xml.gz
- Plain XML guide: https://eliminater74.github.io/PureFusionIPTV-EPG/guide.xml
- Build status: https://eliminater74.github.io/PureFusionIPTV-EPG/status.json
- Logo catalog: https://eliminater74.github.io/PureFusionIPTV-EPG/logos.json
- Logo folder for IPTVEditor: https://github.com/Eliminater74/PureFusionIPTV-EPG/tree/master/logos
- Site index: https://eliminater74.github.io/PureFusionIPTV-EPG/

`guide.xml.gz` is a real gzip XMLTV file. The `github-pages.zip` download on the Actions run is GitHub's internal deploy package. Do not use that file as the guide.

GitHub Pages for this repo is set to build from GitHub Actions. The workflow refreshes the guide at 06:00 UTC and 18:00 UTC.

## Configured channels

3069 USA channels. One row is one unique XMLTV id in [`usa.channels.xml`](usa.channels.xml). TVPassport is used first. TVGuide, OnTVTonight, Pluto TV, Plex, Xumo, Samsung TV Plus US, PBS, MeTV, and TCM fill ids TVPassport does not map. East or HD is used when the same id has more than one listing. The XMLTV id is what players map against.

Playlist ids from WickedIPTV, PinkPoneyClub, and NexusIPTV are published as aliases in [`usa.aliases.json`](usa.aliases.json). 6498 aliases copy a scraped channel onto the playlist `tvg-id`, such as `History.us` for `History.us@East`. An alias is written only when the playlist id or name agrees with the scraped channel. Loose substring matches are rejected.

Channel logos come from the iptv-org database, not from site scraping. After the grab, missing icons are filled from `logos.json`. Local stations such as `ABC (KABC)` use the matching network feed logo, `ABC.us@KABCTV`. Alias channels copy the same icon as the scraped channel they map to. The published `logos.json` is a PureFusion logo catalog keyed by playlist `tvg-id`. Each row is an HTTPS PNG, JPEG, WebP, or GIF, because PureFusionIPTV does not display SVG. Add that catalog in Logo Manager when the playlist logo should be replaced. The same logos are saved as image files in [`logos/`](../logos/). Add `https://github.com/Eliminater74/PureFusionIPTV-EPG/tree/master/logos` in IPTVEditor Channel Logo Settings under Custom GitHub Repositories.

Sources in this file: tvpassport.com 2353, pluto.tv 284, plex.tv 164, i.mjh.nz 144, ontvtonight.com 65, xumo.tv 42, tvguide.com 16, tcm.com 1. TVTV and DistroTV are not used. The TVTV guide API returns 404, and the DistroTV guide host no longer resolves.

The full channel table is in [`CHANNELS.md`](CHANNELS.md).

## Channel file

One `<channel>` is one guide entry:

```xml
<channel site="tvpassport.com" site_id="amc--eastern-feed-hd/6219" lang="en" xmltv_id="AMC.us@East">AMC - Eastern Feed HD</channel>
```

| Attribute | Meaning |
| --- | --- |
| `site` | Scraper. Prefer `tvpassport.com`. |
| `site_id` | That site's channel id. Copy it from the site file. |
| `lang` | Listing language, usually `en`. |
| `xmltv_id` | Stable iptv-org id. |
| text | Display name copied from the site file. |

Keep each `xmltv_id` unique. Do not list the same id from two sites. USA ids and `@US` feeds such as `BBCEarth.uk@US` are allowed.

Playlist `tvg-id` values that differ from the iptv-org id, such as `History.us`, are listed in `usa.aliases.json`. The guide build copies the scraped listings onto those alias ids so PureFusionIPTV and IPTVEditor can map the channel.

Source order when you add a channel:

1. `tvpassport.com` for USA coverage. Its scraper requests the listing page directly, one request at a time, with a short wait between requests. A rate-limit response pauses the rest of the TVPassport queue before retrying.
2. `tvguide.com` when TVPassport has no listing. Its scraper config requests 2 days.
3. `zap2it.com` only when the other two do not have the channel. Many Zap2it rows have an empty `xmltv_id`. Set an official id before copying one.
4. `ontvtonight.com` from `ontvtonight.com_us.channels.xml` only. Skip Canada rows and empty ids.
5. `pluto.tv` from `pluto.tv_us.channels.xml`, then `plex.tv` from `plex.tv_us.channels.xml`, then `xumo.tv` for `.us` ids.
6. `i.mjh.nz` for Samsung TV Plus US (`SamsungTVPlus/us#`), PBS, and MeTV when the id is still missing.

There is no automatic fallback. A failed channel contributes no programmes. The published guide is replaced only when validation passes, including listings for at least 70% of the requested channels.

### Find a channel

```sh
npm run purefusion:find-channel -- AMC
npm run purefusion:find-channel -- "Newsmax" --site=tvpassport.com
```

Copy one printed line into `custom/usa.channels.xml`. Prefer an eastern or national HD row. Skip a line whose `xmltv_id` is empty. `--limit` defaults to 25 and can be raised up to 200.

### Add a channel

1. Search with `purefusion:find-channel`.
2. Paste one `<channel>` line into `custom/usa.channels.xml`.
3. Confirm the `xmltv_id` is unique and the country code is `.us`.
4. Add that channel to the table in [`CHANNELS.md`](CHANNELS.md).
5. Check the file:

```sh
npm run channels:lint -- custom/usa.channels.xml
npm run channels:validate -- custom/usa.channels.xml
```

`wrong_channel_id` or `wrong_feed_id` means the id does not match the current iptv-org database.

### Remove a channel

Delete the `<channel>` line and its row in [`CHANNELS.md`](CHANNELS.md). The next successful build omits it.

## Generate locally

From the repository root:

```sh
npm install
npm run purefusion:test
npm run purefusion:epg
```

Defaults are `DAYS=7` and `MAX_CONNECTIONS=4`. The build requests that many days and keeps only programmes the source returns. TVPassport's own scraper config is 3 days, TVGuide and Zap2it are 2. A CNN page check still showed listing markup six days ahead. Other channels may not. Nothing is invented to fill a gap.

`DAYS` must be 1-14. `MAX_CONNECTIONS` must be 1-5. `MAX_CONNECTIONS` applies to Pluto, Plex, and the other non-TVPassport sources. TVPassport is always grabbed one request at a time.

PowerShell:

```powershell
$env:DAYS = "3"
$env:MAX_CONNECTIONS = "3"
npm run purefusion:epg
```

bash:

```sh
DAYS=3 MAX_CONNECTIONS=3 npm run purefusion:epg
```

A failed run leaves the previous `public/guide.xml`, `public/guide.xml.gz`, and `public/status.json` in place. Check a guide again with:

```sh
npm run purefusion:validate
```

Validation requires a non-empty well-formed XMLTV document, a `<tv>` root, at least one `<channel>`, at least one `<programme>`, at least 8192 bytes, at least 80 percent of the requested lineup, and at least as many programmes as channels. The scraped guide is checked before aliases are added. After aliases, extra playlist ids are allowed.

Rebuild the lineup with `npm run purefusion:lineup` after downloading `https://iptv-org.github.io/api/channels.json` and `feeds.json` into `temp/data/`. That recovers official ids for FAST channels whose site file has an empty `xmltv_id`. Then run `npm run purefusion:aliases` and `npm run purefusion:channels-doc`.

## GitHub Action

Workflow: `.github/workflows/purefusion-usa-epg.yml`

- Schedule: 06:00 UTC and 18:00 UTC.
- Manual run: Actions → PureFusion USA EPG → Run workflow.
- Optional inputs: `days` (default 7) and `maxConnections` (default 4).

The workflow uses Node.js 22 and `npm ci`, downloads channel logo files into `logos/`, commits that folder when it changes, checks that the runner can load a TVPassport listing page, builds only this USA guide, validates it, writes the gzip, `status.json`, and `logos.json`, and deploys `public/` with the official Pages actions. It does not commit the XML into git. A separate TVPassport probe workflow can request 20 listing pages from a GitHub runner before a full rebuild.

The upstream `update` and `format` workflows belong to iptv-org/epg. They need that project's GitHub App, and `update` pushes into iptv-org/api. On this fork those jobs are skipped, and the `update` schedule is turned off. The USA guide only comes from PureFusion USA EPG.

If generation or validation fails, the job stops before deployment. The previous Pages guide stays online.

Workflow: `.github/workflows/cleanup-runs.yml`

- Schedule: 04:15 UTC.
- Manual run: Actions → Cleanup workflow runs → Run workflow.
- Input: `keep` is `5` or `3`. The schedule uses 5.

That job deletes every completed run that did not succeed, including failed, cancelled, and timed-out runs. For each workflow it keeps the newest successes and deletes the older ones. A run that is still in progress stays. Deleting a run does not remove the guide already published to Pages.

## Update from upstream

This fork tracks `upstream` at https://github.com/iptv-org/epg.git.

```sh
git fetch upstream
git merge upstream/master
```

Keep these on a conflict:

- `custom/`
- `public/index.html` and `public/.gitignore`
- `.github/workflows/purefusion-usa-epg.yml`
- `.github/workflows/cleanup-runs.yml`
- `.github/workflows/update.yml` and `.github/workflows/format.yml` (skipped unless the repo is iptv-org/epg)
- the `purefusion:*` scripts in `package.json`

Do not commit `public/guide.xml`, `public/guide.xml.gz`, `public/status.json`, or `public/logos.json`.
