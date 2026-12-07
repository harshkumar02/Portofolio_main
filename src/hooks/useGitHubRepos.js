import { useEffect, useState } from 'react';

const profileUrl = 'https://api.github.com/users/harshkumar02';
const reposUrl = `${profileUrl}/repos?sort=updated&per_page=100&type=public`;
const refreshInterval = 30 * 60 * 1000;
const cacheKey = 'github_portfolio_repos';
const pending = new Map();

// Share requests across overlapping refreshes and React Strict Mode effect replays.
function fetchGitHub(url) {
  if (!pending.has(url)) {
    const request = fetch(url)
      .then(response => {
        if (!response.ok) throw new Error(`GitHub returned ${response.status}`);
        return response.json();
      })
      .finally(() => pending.delete(url));
    pending.set(url, request);
  }
  return pending.get(url);
}

function readCache() {
  try {
    const cached = JSON.parse(localStorage.getItem(cacheKey));
    if (Array.isArray(cached?.repos) && Number.isFinite(cached.totalStars)) return cached;
  } catch {
    // Storage may be unavailable or contain invalid JSON.
  }
  return null;
}

function summarize(repositories) {
  return {
    // Profile stars include forks, while the project grid only shows original work.
    totalStars: repositories.reduce((sum, repo) => sum + repo.stargazers_count, 0),
    repos: repositories.filter(repo => !repo.fork).map(repo => ({
      id: repo.id,
      title: repo.name,
      description: repo.description || 'No description available',
      url: repo.html_url,
      stars: repo.stargazers_count,
      forks: repo.forks_count,
      language: repo.language,
      topics: repo.topics || [],
    })),
  };
}

export function useGitHubRepos() {
  const [data, setData] = useState(readCache);
  const [profile, setProfile] = useState(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    function refresh() {
      fetchGitHub(reposUrl).then(summarize).then(result => {
        if (!active) return;
        setData(result);
        setFailed(false);
        try {
          localStorage.setItem(cacheKey, JSON.stringify(result));
        } catch {
          // Keep live results even when the browser blocks storage.
        }
      }).catch(() => {
        if (active) setFailed(true);
      });

      fetchGitHub(profileUrl).then(result => {
        if (active) setProfile(result);
      }).catch(() => {
        // Profile statistics are optional. Keep the project list available.
      });
    }

    refresh();
    const timer = setInterval(refresh, refreshInterval);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);

  return {
    repos: data?.repos ?? [],
    loading: !data && !failed,
    error: failed
      ? data ? 'GitHub is unavailable. Showing previously loaded projects.' : 'Unable to load GitHub projects.'
      : null,
    stats: profile && data ? {
      publicRepos: profile.public_repos,
      followers: profile.followers,
      totalStars: data.totalStars,
    } : null,
  };
}
