// Reads public GitHub numbers into profile/data/github.json. Needs GITHUB_TOKEN.
import { mkdir, readFile, writeFile } from 'node:fs/promises';

const token = process.env.GITHUB_TOKEN;
if (!token) {
  console.log('No GITHUB_TOKEN: skipping fetch, cards will use sample data.');
  process.exit(0);
}
const { username: login } = JSON.parse(await readFile(new URL('config.json', import.meta.url)));

async function gql(query, variables) {
  const res = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: { authorization: `bearer ${token}`, 'content-type': 'application/json' },
    body: JSON.stringify({ query, variables }),
  });
  const body = await res.json();
  if (!res.ok || body.errors) throw new Error(JSON.stringify(body.errors ?? body));
  return body.data.user;
}

const user = await gql(`query($login:String!){ user(login:$login){
  followers{totalCount} pullRequests{totalCount} issues{totalCount}
  contributionsCollection{ contributionYears contributionCalendar{ totalContributions
    weeks{ contributionDays{ date contributionCount contributionLevel } } } }
}}`, { login });

const repos = [];
for (let after = null; ;) {
  const { repositories: page } = await gql(`query($login:String!,$after:String){ user(login:$login){
    repositories(first:100,after:$after,ownerAffiliations:OWNER,privacy:PUBLIC,isFork:false){
      pageInfo{hasNextPage endCursor}
      nodes{ stargazerCount languages(first:20,orderBy:{field:SIZE,direction:DESC}){ edges{size node{name}} } }
    }}}`, { login, after });
  repos.push(...page.nodes);
  if (!page.pageInfo.hasNextPage) break;
  after = page.pageInfo.endCursor;
}

let commits = 0;
for (const year of user.contributionsCollection.contributionYears) {
  const u = await gql(`query($login:String!,$from:DateTime!,$to:DateTime!){ user(login:$login){
    contributionsCollection(from:$from,to:$to){ totalCommitContributions } }}`,
    { login, from: `${year}-01-01T00:00:00Z`, to: `${year}-12-31T23:59:59Z` });
  commits += u.contributionsCollection.totalCommitContributions;
}

const languages = {};
for (const r of repos) for (const { size, node } of r.languages.edges) languages[node.name] = (languages[node.name] ?? 0) + size;

const LEVELS = ['NONE', 'FIRST_QUARTILE', 'SECOND_QUARTILE', 'THIRD_QUARTILE', 'FOURTH_QUARTILE'];
const calendar = user.contributionsCollection.contributionCalendar;
await mkdir(new URL('data/', import.meta.url), { recursive: true });
await writeFile(new URL('data/github.json', import.meta.url), JSON.stringify({
  stats: {
    commits, PRs: user.pullRequests.totalCount, issues: user.issues.totalCount,
    stars: repos.reduce((n, r) => n + r.stargazerCount, 0), repos: repos.length,
  },
  followers: user.followers.totalCount,
  languages,
  total: calendar.totalContributions,
  weeks: calendar.weeks.map((w) => w.contributionDays.map((d) => ({
    date: d.date, count: d.contributionCount, level: LEVELS.indexOf(d.contributionLevel),
  }))),
}, null, 1));
console.log(`Fetched ${repos.length} repos, ${calendar.totalContributions} contributions.`);
