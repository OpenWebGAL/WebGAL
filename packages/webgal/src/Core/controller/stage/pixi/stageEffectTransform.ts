import { baseTransform } from '@/Core/Modules/stage/stageInterface';
import type { ITransform } from '@/Core/Modules/stage/stageInterface';
import { isUndefined, omitBy } from 'lodash';
import type { WebGALPixiContainer } from './WebGALPixiContainer';

type PixiTransformPatch = ITransform & {
  x?: number;
  y?: number;
  alphaFilterVal?: number;
};

export function assignPixiTransform<T extends PixiTransformPatch>(
  target: T | undefined,
  source?: PixiTransformPatch,
  convertAlpha = true,
) {
  if (!target || !source) return;
  const targetScale = target.scale;
  const targetPosition = target.position;
  const { customFilters, ...restSource } = source;
  if (targetScale) Object.assign(targetScale, omitBy(restSource.scale || {}, isUndefined));
  if (targetPosition) Object.assign(targetPosition, omitBy(restSource.position || {}, isUndefined));
  Object.assign(target, omitBy(restSource, isUndefined));
  target.scale = targetScale;
  target.position = targetPosition;
  if (convertAlpha) {
    const sourceAlpha = restSource.alpha;
    if (sourceAlpha !== undefined) {
      target.alpha = 1;
      target.alphaFilterVal = sourceAlpha;
    }
  }
  if (
    'applyCustomFilters' in target &&
    typeof (target as unknown as WebGALPixiContainer).applyCustomFilters === 'function'
  ) {
    if (customFilters !== undefined) {
      (target as unknown as WebGALPixiContainer).applyCustomFilters(customFilters);
    }
  } else if (customFilters !== undefined) {
    target.customFilters = customFilters;
  }
}

function toPixiTransformPatch(transform: ITransform): PixiTransformPatch {
  const { position, ...rest } = transform;
  return omitBy({ ...rest, x: position?.x, y: position?.y }, isUndefined);
}

export function applyTransformToPixiContainer(
  container: WebGALPixiContainer | null | undefined,
  transform?: ITransform,
) {
  if (!container) return;
  const resolved = transform ?? baseTransform;
  assignPixiTransform(container as unknown as PixiTransformPatch, toPixiTransformPatch(resolved));
  container.applyCustomFilters(resolved.customFilters);
}
