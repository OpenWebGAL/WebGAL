import { parseRawScene } from '../grammar/scriptGrammar';
import { lowerArgs } from '../semantic/lowerArgs';

interface IOptionItem {
  key: string;
  value: string | number | boolean;
}
interface IConfigItem {
  command: string;
  args: string[];
  options: IOptionItem[];
}

export type WebgalConfig = IConfigItem[];

const identityAssetSetter = (name: string) => name;

export function configParser(configText: string): WebgalConfig {
  const rawNodes = parseRawScene(configText);
  const items: WebgalConfig = [];

  for (const node of rawNodes) {
    if (!node.hasColon) {
      continue;
    }
    const command = node.head.trim();
    if (command === '') {
      continue;
    }
    const args = node.content
      .split('|')
      .map((part) => part.trim())
      .filter((part) => part !== '');
    const options = lowerArgs(node.args, identityAssetSetter);
    items.push({ command, args, options });
  }

  return items;
}
