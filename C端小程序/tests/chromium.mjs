import { createRequire } from 'node:module';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';

function playwright() {
  const require = createRequire(import.meta.url);
  const links = join(homedir(), '.cache/ms-playwright/.links');
  const candidates = [process.env.TWINFLOW_PLAYWRIGHT, 'playwright', 'playwright-core'];
  if (existsSync(links))
    for (const f of readdirSync(links)) candidates.push(readFileSync(join(links, f), 'utf8').trim());
  for (const path of candidates.filter(Boolean)) {
    try {
      const { chromium } = require(path);
      if (chromium && (process.env.TWINFLOW_CHROMIUM || existsSync(chromium.executablePath())))
        return chromium;
    } catch {
      /* 旧缓存链接可以失效 */
    }
  }
  throw Error('未找到可用 Playwright。可用 TWINFLOW_PLAYWRIGHT 和 TWINFLOW_CHROMIUM 指向本机安装路径。');
}

const chrome = playwright();
const google = [
  process.env.TWINFLOW_CHROME,
  '/usr/bin/google-chrome-stable',
  '/usr/bin/google-chrome',
  '/opt/google/chrome/google-chrome',
].find((p) => p && existsSync(p));
const engines = [['Chromium', process.env.TWINFLOW_CHROMIUM || undefined]];
if (google && google !== process.env.TWINFLOW_CHROMIUM) engines.push(['Chrome', google]);
export { chrome, google, engines };
