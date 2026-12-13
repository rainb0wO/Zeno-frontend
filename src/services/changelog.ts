import { apiGet } from './http';
import { endpoints } from './endpoints';

export interface ChangelogCommit {
  sha: string;
  date: string;
  message: string;
}

export interface ChangelogEntry {
  version: string;
  updatedAt: string;
  changes: string;
}

export interface ChangelogGroups {
  frontend: ChangelogEntry[];
  backend: ChangelogEntry[];
}

interface ChangelogResponse {
  frontend: ChangelogCommit[];
  backend: ChangelogCommit[];
}

function formatShanghaiTime(value: string): string {
  return new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(new Date(value));
}

function toEntries(commits: ChangelogCommit[]): ChangelogEntry[] {
  return commits
    .slice()
    .sort((a, b) => Date.parse(b.date) - Date.parse(a.date))
    .map((commit) => ({
      version: commit.sha.slice(0, 7),
      updatedAt: formatShanghaiTime(commit.date),
      changes: commit.message.split(/\r?\n/, 1)[0],
    }));
}

export const changelogApi = {
  list: async (): Promise<ChangelogGroups> => {
    const result = await apiGet<ChangelogResponse>(endpoints.changelog, undefined, { skipErrorToast: true });
    if (!Array.isArray(result.frontend) || !Array.isArray(result.backend)) {
      throw new Error('更新记录响应格式不正确');
    }
    return {
      frontend: toEntries(result.frontend),
      backend: toEntries(result.backend),
    };
  },
};
