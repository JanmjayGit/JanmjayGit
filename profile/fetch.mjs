import { mkdir, readFile, writeFile } from 'node:fs/promises';
const dir = new URL('./', import.meta.url);
const { username } = JSON.parse(await readFile(new URL('config.json', dir)));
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
await mkdir(new URL('data/', dir), { recursive: true });
await writeFile(new URL('data/github.json', dir), JSON.stringify(data));
console.log(`Saved ${data.days.length} days for ${username}.`);
