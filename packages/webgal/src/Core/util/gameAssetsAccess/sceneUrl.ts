const HTTP_URL_REGEX = /^https?:\/\//i;
const LEADING_DOT_OR_SLASH_REGEX = /^(?:\.\/|\/)+/;
const SCENE_PREFIX_REGEX = /^game\/scene(?:\/|$)/;

function safeDecodeURI(value: string): string {
  try {
    return decodeURI(value);
  } catch {
    return value;
  }
}

/**
 * 规整相对路径中的斜杠与 `.`、`..` 段，保证同一场景的相对路径表达唯一。
 */
function normalizePathSegments(rawPath: string): string {
  const segments: string[] = [];
  for (const segment of rawPath.split('/')) {
    if (!segment || segment === '.') {
      continue;
    }
    if (segment === '..') {
      segments.pop();
    } else {
      segments.push(segment);
    }
  }
  return segments.join('/');
}

/**
 * 提取相对于 `game/scene/` 的规范化场景路径（外链 URL 原样保留）。
 */
export function getNormalizedScenePath(scenePathOrUrl = ''): string {
  const trimmed = scenePathOrUrl.trim();
  if (!trimmed) {
    return '';
  }
  if (HTTP_URL_REGEX.test(trimmed)) {
    return trimmed;
  }
  const withoutPrefix = safeDecodeURI(trimmed)
    .replace(/\\/g, '/')
    .replace(LEADING_DOT_OR_SLASH_REGEX, '')
    .replace(SCENE_PREFIX_REGEX, '');
  return normalizePathSegments(withoutPrefix);
}

/**
 * 将场景路径或 URL 归一化为引擎内统一的 `sceneUrl`（`./game/scene/<relativePath>` 或外链 URL）。
 */
export function normalizeSceneUrl(sceneUrl = ''): string {
  const relativePath = getNormalizedScenePath(sceneUrl);
  if (!relativePath) {
    return '';
  }
  if (HTTP_URL_REGEX.test(relativePath)) {
    return relativePath;
  }
  return `./game/scene/${relativePath}`;
}
