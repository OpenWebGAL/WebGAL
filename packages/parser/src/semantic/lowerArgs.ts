import { IRawArgNode } from '../grammar/scriptGrammar';
import { fileType } from '../interface/assets';
import { arg } from '../interface/sceneInterface';
import { AssetSetter, CommandArgSchema } from '../registry/commandRegistry';

const VOCAL_EXT_REGEX = /\.(ogg|mp3|wav|opus|m4a|aac|flac)$/i;
/** 严格匹配无多余前导零的十进制有限数字（避免将 "007"、"0x10"、"Infinity" 误转为数值） */
const STRICT_DECIMAL_REGEX = /^[+-]?(?:(?:0|[1-9]\d*)(?:\.\d+)?|\.\d+)$/;

function coerceBySchema(
  value: string | undefined,
  schema: CommandArgSchema,
  assetSetter: AssetSetter,
): string | number | boolean {
  if (value === undefined) {
    return schema.type === 'boolean' ? true : schema.default ?? '';
  }
  switch (schema.type) {
    case 'boolean':
      if (value === 'true' || value === 'false') return value === 'true';
      return typeof schema.default === 'boolean'
        ? schema.default
        : Boolean(value);
    case 'number':
      if (STRICT_DECIMAL_REGEX.test(value)) return Number(value);
      return typeof schema.default === 'number' ? schema.default : 0;
    case 'enum':
      if (schema.options?.includes(value)) return value;
      return typeof schema.default === 'string' ? schema.default : value;
    case 'asset':
      return value !== '' && schema.assetType !== undefined
        ? assetSetter(value, schema.assetType)
        : value;
    case 'string':
    case 'json':
    default:
      return value === '' && typeof schema.default === 'string'
        ? schema.default
        : value;
  }
}

/**
 * 将语法分析产出的原始参数节点列表规约为 WebGAL 标准参数数组。
 * 若指令提供了参数 Schema，则严格按声明类型转换；否则执行保守的字面量推断。
 */
export function lowerArgs(
  rawArgs: IRawArgNode[],
  assetSetter: AssetSetter,
  target: arg[] = [],
  argsSchemaMap?: ReadonlyMap<string, CommandArgSchema>,
): arg[] {
  for (let i = 0; i < rawArgs.length; i++) {
    const raw = rawArgs[i];
    const key = raw.key.trim();
    if (key === '' && raw.value === undefined) {
      continue;
    }

    const value = raw.value !== undefined ? raw.value.trim() : undefined;
    const schema = argsSchemaMap?.get(key);

    if (schema) {
      target.push({ key, value: coerceBySchema(value, schema, assetSetter) });
    } else if (VOCAL_EXT_REGEX.test(key)) {
      const vocalFile = value !== undefined ? `${key}=${value}` : key;
      target.push({
        key: 'vocal',
        value: assetSetter(vocalFile, fileType.vocal),
      });
    } else if (key === 'vocal' && value !== undefined) {
      target.push({
        key,
        value: assetSetter(value, fileType.vocal),
      });
    } else if (value === undefined) {
      target.push({ key, value: true });
    } else if (value === 'true' || value === 'false') {
      target.push({ key, value: value === 'true' });
    } else if (value !== '' && STRICT_DECIMAL_REGEX.test(value)) {
      target.push({ key, value: Number(value) });
    } else {
      target.push({ key, value });
    }
  }

  return target;
}
