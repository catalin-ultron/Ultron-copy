const { Actor, log } = require('apify');
const https = require('https');
const { HttpsProxyAgent } = require('https-proxy-agent');

process.on('uncaughtException', (err) => {
    console.error('UNCAUGHT:', err.message, err.stack);
});

function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

function httpsGetOnce(url, headers, agent, timeout = 20000) {
    return new Promise((resolve, reject) => {
        const req = https.get(url, { headers, timeout, agent }, (res) => {
            let data = '';
            res.on('data', chunk => data += chunk);
            res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: data }));
        });
        req.on('error', reject);
        req.on('timeout', () => { req.destroy(); reject(new Error('timeout')); });
    });
}

async function httpsGet(url, headers, agent, timeout = 20000, _depth = 0) {
    const res = await httpsGetOnce(url, headers, agent, timeout);
    if ((res.status === 301 || res.status === 302 || res.status === 307 || res.status === 308) && res.headers.location && _depth < 3) {
        const location = res.headers.location;
        log.info(`Redirect ${res.status} → ${location.slice(0, 120)}`);
        return httpsGet(location, headers, agent, timeout, _depth + 1);
    }
    return res;
}

async function getJsessionid(liAtCookie, agent) {
    const homeRes = await httpsGet('https://www.linkedin.com/', {
        'cookie': `li_at=${liAtCookie}`,
        'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    }, agent);

    // 3xx = redirect to login page = expired cookie
    if (homeRes.status >= 300 && homeRes.status < 400) {
        log.warning(`LinkedIn redirected (${homeRes.status}) — li_at is expired`);
        return { jsessionid: null, expired: true };
    }

    let jsessionid = '';
    const cookies = homeRes.headers['set-cookie'] || [];
    for (const c of (Array.isArray(cookies) ? cookies : [cookies])) {
        const match = c.match(/JSESSIONID="?([^";]+)"?/);
        if (match) jsessionid = match[1].replace(/"/g, '');
    }

    if (!jsessionid) {
        // 200 but no JSESSIONID — with residential proxies this means expired
        log.warning('No JSESSIONID in LinkedIn response — li_at is likely expired');
        return { jsessionid: null, expired: true };
    }

    return { jsessionid, expired: false };
}

async function linkedInSearch(query, liAtCookie, jsessionid, agent, start = 0, count = 10) {
    try {
        const keywords = encodeURIComponent(query);
        const url = `https://www.linkedin.com/voyager/api/search/dash/clusters?decorationId=com.linkedin.voyager.dash.deco.search.SearchClusterCollection-186&origin=GLOBAL_SEARCH_HEADER&q=all&query=(keywords:${keywords},flagshipSearchIntent:SEARCH_SRP,queryParameters:(resultType:List(PEOPLE)))&start=${start}&count=${count}`;

        const headers = {
            'cookie': `li_at=${liAtCookie}; JSESSIONID="${jsessionid}"`,
            'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
            'accept': 'application/vnd.linkedin.normalized+json+2.1',
            'x-li-lang': 'en_US',
            'x-restli-protocol-version': '2.0.0',
            'csrf-token': jsessionid,
        };

        const res = await httpsGet(url, headers, agent);

        if (res.status !== 200) {
            log.warning(`LinkedIn search HTTP ${res.status} — body: ${res.body.slice(0, 200)}`);
            return [];
        }

        const data = JSON.parse(res.body);
        const people = [];
        const included = data.included || [];

        for (const entity of included) {
            const type = entity['$type'] || '';
            if (type.includes('MiniProfile') || (entity.publicIdentifier && entity.firstName)) {
                const publicId = entity.publicIdentifier || '';
                if (!publicId) continue;
                people.push({
                    name: `${entity.firstName || ''} ${entity.lastName || ''}`.trim(),
                    headline: entity.occupation || '',
                    profileUrl: `https://www.linkedin.com/in/${publicId}`,
                    publicIdentifier: publicId,
                    query,
                });
            }
        }

        for (const entity of included) {
            const type = entity['$type'] || '';
            if (type.includes('SearchHitV2') || type.includes('EntityResultViewModel')) {
                const title = entity.title?.text || '';
                const subtitle = entity.primarySubtitle?.text || entity.headline?.text || '';
                const navUrl = entity.navigationUrl || '';
                const match = navUrl.match(/linkedin\.com\/in\/([^?/]+)/);
                if (match && title) {
                    const exists = people.some(p => p.publicIdentifier === match[1]);
                    if (!exists) {
                        people.push({
                            name: title,
                            headline: subtitle,
                            location: entity.secondarySubtitle?.text || '',
                            profileUrl: `https://www.linkedin.com/in/${match[1]}`,
                            publicIdentifier: match[1],
                            query,
                        });
                    }
                }
            }
        }

        return people;
    } catch (e) {
        log.warning(`LinkedIn search error for "${query}": ${e.message}`);
        return [];
    }
}

const INVESTOR_QUERIES = [
    '"angel investor" AI SaaS seed',
    '"angel investor" B2B automation startup',
    '"angel investor" artificial intelligence early stage',
    '"venture partner" seed pre-seed artificial intelligence',
    '"general partner" seed fund B2B SaaS',
    '"managing partner" early stage venture capital AI',
    '"principal" venture capital seed AI automation',
    '"investment associate" venture capital AI',
    '"scout" venture capital',
    '"startup advisor" introductions investors',
    '"deal flow" venture capital introductions',
    '"fractional CFO" startup fundraising',
    '"startup consultant" fundraising seed',
    '"entrepreneur in residence" venture capital',
    '"investor relations" startup accelerator',
    '"program manager" startup accelerator AI',
    '"managing director" accelerator incubator AI',
    '"syndicate lead" angel investing',
];

Actor.main(async () => {
    log.info('=== ULTRON LINKEDIN PROSPECTOR v2.0 ===');

    const input = await Actor.getInput() || {};
    const liAtCookie = input.li_at;

    if (!liAtCookie) {
        log.error('li_at cookie is required — no fallback');
        await Actor.pushData([{ error: 'li_at_missing' }]);
        return;
    }

    // Set up residential proxy
    let agent;
    const proxyPassword = process.env.APIFY_PROXY_PASSWORD || '';
    if (proxyPassword) {
        const sessionId = Math.floor(Math.random() * 10000);
        const proxyUrl = `http://groups-BUYPROXIES94952,session-s${sessionId}:${proxyPassword}@proxy.apify.com:8000`;
        agent = new HttpsProxyAgent(proxyUrl);
        log.info(`Residential proxy: BUYPROXIES94952 session s${sessionId}`);
    } else {
        log.warning('APIFY_PROXY_PASSWORD not set — running without proxy (LinkedIn may block)');
    }

    const customQueries = input.queries || INVESTOR_QUERIES;
    const maxResultsPerQuery = input.max_results_per_query || 50;
    const searchDelay = input.search_delay || 5000;

    log.info(`Queries: ${customQueries.length} | Max per query: ${maxResultsPerQuery}`);

    // Verify li_at and get initial JSESSIONID
    log.info('Getting LinkedIn JSESSIONID...');
    const { jsessionid: initialJsessionid, expired } = await getJsessionid(liAtCookie, agent);

    if (expired) {
        log.error('li_at cookie is expired or invalid — aborting');
        await Actor.pushData([{ error: 'li_at_expired' }]);
        return;
    }

    let jsessionid = initialJsessionid;
    log.info(`JSESSIONID: ${jsessionid.slice(0, 20)}...`);

    const kvStore = await Actor.openKeyValueStore();
    let seenProfiles = {};
    if (!input.reset_seen) {
        try {
            const stored = await kvStore.getValue('seen_profiles');
            if (stored) seenProfiles = stored;
            log.info(`Loaded ${Object.keys(seenProfiles).length} previously seen profiles`);
        } catch {
            log.info('No previous profiles, starting fresh');
        }
    }

    const allPeople = [];

    for (let qi = 0; qi < customQueries.length; qi++) {
        const query = customQueries[qi];
        log.info(`[${qi + 1}/${customQueries.length}] Searching: "${query}"`);

        // Refresh JSESSIONID every 5 queries
        if (qi > 0 && qi % 5 === 0) {
            log.info('Refreshing JSESSIONID...');
            const { jsessionid: newJ, expired: exp } = await getJsessionid(liAtCookie, agent);
            if (exp) {
                log.error('li_at expired during run — stopping');
                await Actor.pushData([{ error: 'li_at_expired' }]);
                break;
            }
            jsessionid = newJ;
        }

        let totalForQuery = 0;
        const queryResults = [];
        for (let start = 0; start < maxResultsPerQuery; start += 10) {
            const results = await linkedInSearch(query, liAtCookie, jsessionid, agent, start, 10);
            if (results.length === 0) break;

            for (const person of results) {
                if (seenProfiles[person.profileUrl]) continue;
                seenProfiles[person.profileUrl] = new Date().toISOString();
                allPeople.push(person);
                queryResults.push(person);
                totalForQuery++;
            }

            log.info(`  Page ${Math.floor(start / 10) + 1}: ${results.length} results (${totalForQuery} new)`);
            await sleep(searchDelay + Math.random() * 2000);
        }

        log.info(`  Total new for query: ${totalForQuery}`);

        if (queryResults.length > 0) {
            await Actor.pushData(queryResults);
            log.info(`  Pushed ${queryResults.length} to dataset`);
        }

        await sleep(searchDelay * 2 + Math.random() * 3000);
    }

    log.info(`\nTotal new profiles found: ${allPeople.length}`);
    await kvStore.setValue('seen_profiles', seenProfiles);
    log.info(`Saved ${Object.keys(seenProfiles).length} total seen profiles`);
    log.info('=== ULTRON LINKEDIN PROSPECTOR COMPLETE ===');
});
