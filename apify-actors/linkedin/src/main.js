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
        log.info(`Redirect ${res.status}[${_depth}] → ${location}`);
        return httpsGet(location, headers, agent, timeout, _depth + 1);
    }
    return res;
}

function httpsPost(url, headers, body, timeout = 15000) {
    return new Promise((resolve, reject) => {
        const parsed = new URL(url);
        const data = JSON.stringify(body);
        const options = {
            hostname: parsed.hostname,
            port: parsed.port || 443,
            path: parsed.pathname + parsed.search,
            method: 'POST',
            headers: {
                ...headers,
                'Content-Type': 'application/json',
                'Content-Length': Buffer.byteLength(data),
            },
            timeout,
        };
        const req = https.request(options, (res) => {
            let responseData = '';
            res.on('data', chunk => responseData += chunk);
            res.on('end', () => resolve({ status: res.statusCode, body: responseData }));
        });
        req.on('error', reject);
        req.on('timeout', () => { req.destroy(); reject(new Error('timeout')); });
        req.write(data);
        req.end();
    });
}

const COMPANY_BLACKLIST = new Set([
    'professional profile', 'linkedin profile', 'linkedin member', 'view profile',
    'connect on linkedin', 'linkedin', 'linkedin.com',
]);
const COMPANY_FILLER = /^(in |as |at |for |from |with |by |of |to |through |across |spanning |helping |building |growing |leading |former |ex-|based |reflecting |reflects |working |focused |dedicated |passionate |experienced |seasoned )/i;

function cleanCompany(c) {
    if (!c) return '';
    c = c.trim().replace(/\.*$/, '').trim();
    if (c.length < 2 || c.length > 60) return '';
    if (COMPANY_BLACKLIST.has(c.toLowerCase())) return '';
    if (COMPANY_FILLER.test(c)) return '';
    if (c.split(/\s+/).length > 5) return '';
    // Reject comma-separated lists ("SaaS, AI and fundraising", "Facebook, LinkedIn, Twitter")
    if (c.includes(',')) return '';
    return c;
}

function applyAtExtraction(str) {
    const atMatch = str.match(/\bat\s+(.+?)(?:\s*[|·•–—,]|$)/i) || str.match(/@\s*(.+?)(?:\s*[|·•–—,]|$)/);
    if (atMatch) return atMatch[1].trim().replace(/\s*[-–—].*/, '').trim();
    return str;
}

function parseCompanyFromHeadline(headline) {
    if (!headline) return '';
    const atMatch = headline.match(/(?:^|\s)(?:at|@)\s+([^|·•,\n]+)/i);
    if (atMatch) return cleanCompany(atMatch[1].trim().replace(/\.*$/, ''));
    const roleMatch = headline.match(/(?:founder|co-founder|ceo|cto|coo|cfo|partner|gp|director)\s*(?:of|at|,|@|-)\s*([^|·•\n]+)/i);
    if (roleMatch) return cleanCompany(roleMatch[1].trim().replace(/\.*$/, ''));
    return '';
}

function extractCompanyFromTitle(title) {
    if (!title) return '';
    const t = title.replace(/\s*\|\s*linkedin\b.*/i, '').trim();
    const firstDash = t.indexOf(' - ');
    if (firstDash === -1) return '';
    const headline = t.substring(firstDash + 3).trim();

    // Priority 1: explicit "at / @" pattern
    const atMatch = headline.match(/\bat\s+(.+?)(?:\s*[|·•–—]|$)/i) || headline.match(/@\s*(.+?)(?:\s*[|·•–—]|$)/);
    if (atMatch) {
        const c = cleanCompany(atMatch[1].trim().replace(/\s*[-–—].*/, '').trim());
        if (c) return c;
    }

    // Priority 2: flatten all "|" and " - " segments, try right-to-left
    const allSegs = headline.split(/\s*[|·•]\s*|\s+-\s+/).map(s => s.trim()).filter(Boolean);
    for (let i = allSegs.length - 1; i >= 0; i--) {
        const c = cleanCompany(allSegs[i]);
        if (c) return c;
    }
    return '';
}

function extractHeadlineKeyword(headline) {
    if (!headline) return '';
    const roles = ['investor', 'founder', 'partner', 'ceo', 'cto', 'coo', 'cfo', 'director', 'principal', 'associate', 'advisor', 'manager'];
    const lower = headline.toLowerCase();
    for (const role of roles) {
        if (lower.includes(role)) return role;
    }
    return headline.split(/[\s,|·•]+/)[0] || '';
}

async function youComContents(profileUrls, youApiKey) {
    const result = {};
    if (!youApiKey || !profileUrls.length) return result;
    for (let i = 0; i < profileUrls.length; i += 10) {
        const batch = profileUrls.slice(i, i + 10);
        try {
            const res = await httpsPost('https://ydc-index.io/v1/contents',
                { 'X-API-KEY': youApiKey },
                { urls: batch, formats: ['metadata'], crawl_timeout: 20 },
                50000);
            if (res.status !== 200) {
                log.warning(`you.com contents HTTP ${res.status}: ${res.body.slice(0, 100)}`);
                continue;
            }
            const items = JSON.parse(res.body);
            for (const item of (Array.isArray(items) ? items : [])) {
                const itemUrl = (item.url || '').replace(/\/$/, '');
                if (itemUrl) result[itemUrl] = extractCompanyFromTitle(item.title || '');
            }
        } catch (e) {
            log.warning(`you.com contents error: ${e.message}`);
        }
    }
    return result;
}

const YOU_AGGREGATORS = ['linkedin.com', 'crunchbase.com', 'bloomberg.com', 'wikipedia.org', 'twitter.com', 'x.com', 'facebook.com'];

async function youComSearchCompany(name, keyword, youApiKey) {
    if (!youApiKey || !name) return '';
    const query = keyword ? `"${name}" ${keyword}` : `"${name}"`;
    const url = `https://ydc-index.io/v1/search?query=${encodeURIComponent(query)}&num_web_results=5`;
    try {
        const res = await httpsGet(url, { 'X-API-KEY': youApiKey }, null, 10000);
        if (res.status !== 200) return '';
        const data = JSON.parse(res.body);
        const results = (data && data.results && data.results.web) || [];
        // Pass 1: "Experience: Role at Company" in snippet → extract + clean
        for (const r of results) {
            const desc = r.description || '';
            const expMatch = desc.match(/Experience[:\s]+([^\n•]+)/i);
            if (expMatch) {
                const c = cleanCompany(applyAtExtraction(expMatch[1].trim()));
                if (c) return c;
            }
        }
        // Pass 2: non-aggregator page title "Name - Role at Company | Site"
        for (const r of results) {
            const rUrl = r.url || '';
            if (YOU_AGGREGATORS.some(a => rUrl.includes(a))) continue;
            const m = (r.title || '').match(/^[^-]+ - ([^|]+)/);
            if (m) {
                const c = cleanCompany(applyAtExtraction(m[1].trim()));
                if (c) return c;
            }
        }
    } catch (e) {
        log.warning(`you.com search error: ${e.message}`);
    }
    return '';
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
    const youApiKey = input.you_api_key || '';
    if (youApiKey) {
        log.info('you.com company enrichment: enabled');
    } else {
        log.warning('you_api_key not set — company enrichment will be skipped');
    }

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

        // Enrich with company data before pushing
        if (queryResults.length > 0) {
            // Step 1: headline parse (free, instant — covers ~60% of cases)
            const needsEnrichment = [];
            for (const person of queryResults) {
                const company = parseCompanyFromHeadline(person.headline);
                if (company) {
                    person.company = company;
                    log.info(`  [headline] ${person.name}: company="${company}"`);
                } else {
                    needsEnrichment.push(person);
                }
            }

            // Step 2: you.com Contents batch for remaining profiles
            if (youApiKey && needsEnrichment.length > 0) {
                const profileUrls = needsEnrichment.map(p => p.profileUrl);
                const companyMap = await youComContents(profileUrls, youApiKey);
                const stillMissing = [];
                for (const person of needsEnrichment) {
                    const company = companyMap[(person.profileUrl || '').replace(/\/$/, '')] || '';
                    if (company) {
                        person.company = company;
                        log.info(`  [you-contents] ${person.name}: company="${company}"`);
                    } else {
                        stillMissing.push(person);
                    }
                }

                // Step 3: you.com Search for final misses
                for (const person of stillMissing) {
                    const keyword = extractHeadlineKeyword(person.headline);
                    const company = await youComSearchCompany(person.name, keyword, youApiKey);
                    if (company) {
                        person.company = company;
                        log.info(`  [you-search] ${person.name}: company="${company}"`);
                    }
                    await sleep(300);
                }
            }
        }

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
