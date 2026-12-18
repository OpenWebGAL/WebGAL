import { expect, it } from 'vitest';
import { assetSetter, fileType } from '../src/Core/util/gameAssetsAccess/assetSetter';
import { getNormalizedScenePath, normalizeSceneUrl } from '../src/Core/util/gameAssetsAccess/sceneUrl';

it.each([
  ['start.txt', 'start.txt', './game/scene/start.txt'],
  ['./start.txt', 'start.txt', './game/scene/start.txt'],
  ['/start.txt', 'start.txt', './game/scene/start.txt'],
  ['./game/scene/start.txt', 'start.txt', './game/scene/start.txt'],
  ['game/scene/start.txt', 'start.txt', './game/scene/start.txt'],
  ['./game/scene/./routeA//shared.txt', 'routeA/shared.txt', './game/scene/routeA/shared.txt'],
  ['routeA\\sub\\..\\shared.txt', 'routeA/shared.txt', './game/scene/routeA/shared.txt'],
  ['./game/scene/%E7%AC%AC%E4%B8%80%E7%AB%A0/start.txt', '第一章/start.txt', './game/scene/第一章/start.txt'],
  ['./game/scene/100%clear.txt', '100%clear.txt', './game/scene/100%clear.txt'],
  ['https://example.com/game/scene/start.txt', 'https://example.com/game/scene/start.txt', 'https://example.com/game/scene/start.txt'],
  ['./game/scene/', '', ''],
  ['', '', ''],
])('normalizes scene path and url for %s', (input, expectedPath, expectedUrl) => {
  expect(getNormalizedScenePath(input)).toBe(expectedPath);
  expect(normalizeSceneUrl(input)).toBe(expectedUrl);
  expect(normalizeSceneUrl(expectedUrl)).toBe(expectedUrl);
});

it('normalizes scene asset paths in assetSetter', () => {
  expect(assetSetter('./routeA\\shared.txt', fileType.scene)).toBe('./game/scene/routeA/shared.txt');
  expect(assetSetter('./game/scene/routeA/shared.txt', fileType.scene)).toBe('./game/scene/routeA/shared.txt');
  expect(assetSetter('https://example.com/a.txt', fileType.scene)).toBe('https://example.com/a.txt');
});
