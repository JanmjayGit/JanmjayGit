import { mkdir, readFile, writeFile } from 'node:fs/promises';
const dir = new URL('./', import.meta.url);
const { username, leetcode } = JSON.parse(await readFile(new URL('config.json', dir)));
const token = process.env.GITHUB_TOKEN;
if (!token) { console.log('No GITHUB_TOKEN set, skipping fetch.'); process.exit(0); }

const query = `query($login:String!,$after:String){ user(login:$login){
  followers{totalCount} pullRequests{totalCount} issues{totalCount}
  contributionsCollection{ totalCommitContributions contributionCalendar{ totalContributions
    weeks{ contributionDays{ date contributionCount contributionLevel } } } }
  repositories(first:100,after:$after,ownerAffiliations:OWNER,privacy:PUBLIC,isFork:false){
    totalCount pageInfo{hasNextPage endCursor}
    nodes{ stargazerCount languages(first:20){ edges{ size node{name} } } } } } }`;

let after = null, user, stars = 0; const languages = {};
do {
  const res = await fetch('https://api.github.com/graphql', {
    method: 'POST', headers: { Authorization: `bearer ${token}`, 'User-Agent': 'profile-cards' },
    body: JSON.stringify({ query, variables: { login: username, after } }),
  });
  const json = await res.json();
  if (!res.ok || json.errors || !json.data?.user) throw new Error(JSON.stringify(json.errors ?? json));
  user = json.data.user;
  for (const repo of user.repositories.nodes) {
    stars += repo.stargazerCount;
    for (const { size, node } of repo.languages.edges) languages[node.name] = (languages[node.name] ?? 0) + size;
  }
  after = user.repositories.pageInfo.hasNextPage ? user.repositories.pageInfo.endCursor : null;
} while (after);

const c = user.contributionsCollection;
const levels = ['NONE', 'FIRST_QUARTILE', 'SECOND_QUARTILE', 'THIRD_QUARTILE', 'FOURTH_QUARTILE'];
const data = {
  commits: c.totalCommitContributions, prs: user.pullRequests.totalCount, issues: user.issues.totalCount,
  stars, repos: user.repositories.totalCount, followers: user.followers.totalCount, languages,
  total: c.contributionCalendar.totalContributions,
  days: c.contributionCalendar.weeks.flatMap(w => w.contributionDays)
    .map(d => ({ date: d.date, count: d.contributionCount, level: levels.indexOf(d.contributionLevel) })),
};
// LeetCode has no official API. If this fails, the GitHub cards must still update.
if (leetcode) try {
  const res = await fetch('https://leetcode.com/graphql', {
    method: 'POST', headers: { 'Content-Type': 'application/json', Referer: 'https://leetcode.com', 'User-Agent': 'profile-cards' },
    body: JSON.stringify({ variables: { u: leetcode }, query: `query($u:String!){ matchedUser(username:$u){
      submitStatsGlobal{ acSubmissionNum{ difficulty count } } userCalendar{ streak totalActiveDays submissionCalendar } } }` }),
  });
  const u = (await res.json()).data?.matchedUser;
  if (!u) throw new Error(`no profile returned (HTTP ${res.status})`);
  const calendar = JSON.parse(u.userCalendar.submissionCalendar), today = Math.floor(Date.now() / 86400000);
  data.leetcode = {
    solved: Object.fromEntries(u.submitStatsGlobal.acSubmissionNum.map(s => [s.difficulty, s.count])),
    streak: u.userCalendar.streak, activeDays: u.userCalendar.totalActiveDays,
    days: Array.from({ length: 365 }, (_, i) => {
      const t = (today - 364 + i) * 86400;
      return { date: new Date(t * 1000).toISOString().slice(0, 10), count: calendar[t] ?? 0 };
    }),
  };
} catch (e) { console.log(`::warning::LeetCode fetch failed: ${e.message}`); }
await mkdir(new URL('data/', dir), { recursive: true });
await writeFile(new URL('data/github.json', dir), JSON.stringify(data));
console.log(`Saved ${data.days.length} days for ${username}.`);
