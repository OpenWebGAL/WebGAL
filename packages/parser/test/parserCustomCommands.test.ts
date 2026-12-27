import * as fsp from 'fs/promises';
import { describe, expect, test } from 'vitest';
import SceneParser, {
  ADD_NEXT_ARG_LIST,
  defineCommand,
  parseChooseOptions,
  SCRIPT_CONFIG,
} from '../src/index';
import { fileType } from '../src/interface/assets';
import { commandType, IAsset } from '../src/interface/sceneInterface';
import { sceneTextPreProcess } from '../src/sceneTextPreProcessor';
import { scriptParser as legacyScriptParser } from '../src/scriptParser/scriptParser';

const identitySetter = (fileName: string) => fileName;
const prefixedSetter = (fileName: string, type: fileType) =>
  `./game/${fileType[type]}/${fileName}`;

describe('Chevrotain formal parser edge cases', () => {
  const parser = new SceneParser(
    () => {},
    prefixedSetter,
    ADD_NEXT_ARG_LIST,
    SCRIPT_CONFIG,
  );

  test('handles narration, close textbox, continuation dialogue, and rich-text escaped semicolons', () => {
    const script = [
      ':这是一句旁白;',
      ':;',
      '雪之下雪乃:请用茶 -v1.ogg;',
      '对不起，等很久了吗？ -v2.wav;',
      String.raw`WebGAL:[文本](style-alltext=font-style:italic\;font-size:80%\; style=color:#66327C\; ruby=wen ben); 行内注释`,
      '{name}:很高兴遇见你，{target}！;',
    ].join('\n');

    const { sentenceList } = parser.parse(script, 'edge', '/edge.txt');

    expect(sentenceList[0]).toMatchObject({
      command: commandType.say,
      commandRaw: '',
      content: '这是一句旁白',
      args: [{ key: 'speaker', value: '' }],
    });
    expect(sentenceList[1]).toMatchObject({
      command: commandType.say,
      commandRaw: '',
      content: '',
      args: [{ key: 'speaker', value: '' }],
    });
    expect(sentenceList[2]).toMatchObject({
      command: commandType.say,
      content: '请用茶',
      args: [
        { key: 'speaker', value: '雪之下雪乃' },
        { key: 'vocal', value: './game/vocal/v1.ogg' },
      ],
    });
    expect(sentenceList[3]).toMatchObject({
      command: commandType.say,
      content: '对不起，等很久了吗？',
      args: [{ key: 'vocal', value: './game/vocal/v2.wav' }],
    });
    expect(sentenceList[4]).toMatchObject({
      command: commandType.say,
      content:
        '[文本](style-alltext=font-style:italic;font-size:80%; style=color:#66327C; ruby=wen ben)',
      args: [{ key: 'speaker', value: 'WebGAL' }],
      inlineComment: '行内注释',
    });
    expect(sentenceList[5]).toMatchObject({
      command: commandType.say,
      content: '很高兴遇见你，{target}！',
      args: [{ key: 'speaker', value: '{name}' }],
    });
  });

  test('handles conditional choose and escaped colons/pipes in choose options', () => {
    const script = String.raw`choose:(hasTicket==true)->出示门票:ticket|(doorPower>0)[doorPower>1]->强行开门\:硬闯:chapter2.txt|保留\|竖线:home -defaultChoose=2;`;
    const { sentenceList, subSceneList } = parser.parse(
      script,
      'ch',
      '/ch.txt',
    );

    expect(sentenceList[0]).toMatchObject({
      command: commandType.choose,
      content: String.raw`(hasTicket==true)->出示门票:ticket|(doorPower>0)[doorPower>1]->强行开门\:硬闯:./game/scene/chapter2.txt|保留\|竖线:home`,
      args: [{ key: 'defaultChoose', value: 2 }],
      subScene: ['./game/scene/chapter2.txt'],
    });
    expect(subSceneList).toEqual(['./game/scene/chapter2.txt']);

    expect(parseChooseOptions(sentenceList[0].content)).toEqual([
      { label: '(hasTicket==true)->出示门票', target: 'ticket' },
      {
        label: String.raw`(doorPower>0)[doorPower>1]->强行开门\:硬闯`,
        target: './game/scene/chapter2.txt',
      },
      { label: String.raw`保留\|竖线`, target: 'home' },
    ]);
  });

  test('handles colonless commands with arguments (including enterTitle) and exposes parseAst', () => {
    const script =
      'pixiInit -when=a==1;\nsetVar:a=1 -global;\nenterTitle -bg=title_after.webp -bgm=title_after.ogg -when=trueEnd==true;\nenterTitle;';
    const { sentenceList } = parser.parse(script, 'test', '/test.txt');

    expect(sentenceList[0]).toMatchObject({
      command: commandType.pixiInit,
      commandRaw: 'pixiInit',
      args: [
        { key: 'next', value: true },
        { key: 'when', value: 'a==1' },
      ],
    });
    expect(sentenceList[2]).toMatchObject({
      command: commandType.enterTitle,
      commandRaw: 'enterTitle',
      content: '',
      args: [
        { key: 'bg', value: './game/background/title_after.webp' },
        { key: 'bgm', value: './game/bgm/title_after.ogg' },
        { key: 'when', value: 'trueEnd==true' },
      ],
      sentenceAssets: [
        {
          name: './game/background/title_after.webp',
          url: './game/background/title_after.webp',
          type: fileType.background,
          lineNumber: 2,
        },
        {
          name: './game/bgm/title_after.ogg',
          url: './game/bgm/title_after.ogg',
          type: fileType.bgm,
          lineNumber: 2,
        },
      ],
    });
    expect(sentenceList[3]).toMatchObject({
      command: commandType.enterTitle,
      commandRaw: 'enterTitle',
      content: '',
      args: [],
    });

    const ast = parser.parseAst(script);
    expect(ast).toHaveLength(4);
    expect(ast[0]).toMatchObject({
      head: 'pixiInit',
      hasColon: false,
      args: [{ key: 'when', value: 'a==1' }],
    });
    expect(ast[1]).toMatchObject({
      head: 'setVar',
      hasColon: true,
      content: 'a=1',
      args: [{ key: 'global', value: undefined }],
    });
  });

  test('matches legacy parser output across real scene fixtures', async () => {
    const legacyConfigMap = new Map(
      SCRIPT_CONFIG.map((item) => [item.scriptString, item]),
    );
    const newParser = new SceneParser(
      () => {},
      identitySetter,
      ADD_NEXT_ARG_LIST,
      SCRIPT_CONFIG,
    );

    for (const file of [
      'start.txt',
      'choose.txt',
      'var.txt',
      'long-script.txt',
    ]) {
      const raw = (
        await fsp.readFile(`test/test-resources/${file}`)
      ).toString();
      const newResult = newParser.parse(raw, file, `/${file}`);
      const lines = sceneTextPreProcess(raw).split('\n');

      expect(newResult.sentenceList).toHaveLength(lines.length);
      for (let i = 0; i < lines.length; i++) {
        const legacySentence = legacyScriptParser(
          lines[i],
          identitySetter,
          ADD_NEXT_ARG_LIST,
          legacyConfigMap,
          i,
          true,
        );
        const {
          startLine: _ns,
          endLine: _ne,
          isLineBreakHolder: _nh,
          commandRaw: newCommandRaw,
          ...newCore
        } = newResult.sentenceList[i];
        const {
          startLine: _ls,
          endLine: _le,
          isLineBreakHolder: _lh,
          commandRaw: legacyCommandRaw,
          ...legacyCore
        } = legacySentence;
        expect(newCore, `${file} line ${i}`).toEqual(legacyCore);
        if (
          newCore.command !== commandType.say ||
          !legacyCommandRaw.includes(' -')
        ) {
          expect(newCommandRaw, `${file} line ${i} commandRaw`).toEqual(
            legacyCommandRaw,
          );
        }
      }
    }
  });
});

describe('User custom command extensibility', () => {
  test('supports string CommandIds without numeric enum casts, with assets & autoNext', () => {
    const prefetched: IAsset[] = [];
    const playSpineCmd = defineCommand({
      scriptString: 'playSpine',
      autoNext: true,
      assetType: fileType.figure,
      collectAsset: true,
    });

    const parser = new SceneParser(
      (assets) => prefetched.push(...assets),
      prefixedSetter,
      ADD_NEXT_ARG_LIST,
      [...SCRIPT_CONFIG, playSpineCmd],
    );

    const result = parser.parse(
      'playSpine:hero.skel -motion=idle -loop=true;\nplaySpine:none;',
      'custom',
      '/custom.txt',
    );

    expect(result.sentenceList[0]).toMatchObject({
      command: 'playSpine',
      commandRaw: 'playSpine',
      content: './game/figure/hero.skel',
      args: [
        { key: 'next', value: true },
        { key: 'motion', value: 'idle' },
        { key: 'loop', value: true },
      ],
      sentenceAssets: [
        {
          name: './game/figure/hero.skel',
          url: './game/figure/hero.skel',
          type: fileType.figure,
          lineNumber: 0,
        },
      ],
    });
    expect(result.sentenceList[1]).toMatchObject({
      command: 'playSpine',
      content: '',
      sentenceAssets: [],
    });
    expect(prefetched).toHaveLength(1);
  });

  test('supports boot-time registerCommand and custom content/args/asset/subScene hooks', () => {
    const parser = new SceneParser(
      () => {},
      prefixedSetter,
      ADD_NEXT_ARG_LIST,
      SCRIPT_CONFIG,
    );

    // 注册前同名语句按 WebGAL 规则被视为说话人对话
    const before = parser.parse('camera:zoomIn -scale=1.5;', 't', '/t.txt');
    expect(before.sentenceList[0].command).toBe(commandType.say);
    expect(before.sentenceList[0].args).toContainEqual({
      key: 'speaker',
      value: 'camera',
    });

    // 动态注册自定义指令（直接以字符串名作为 CommandId）
    parser.registerCommands([
      defineCommand({
        scriptString: 'mygo.camera',
        preserveNone: true,
        argsSchema: [
          { key: 'id', type: 'string' },
          { key: 'overlay', type: 'asset', assetType: fileType.tex },
        ],
        parseContent: (raw) => raw.toUpperCase(),
        parseArgs: (args) => [...args, { key: 'easing', value: 'easeOut' }],
      }),
      defineCommand({
        scriptString: 'teleport',
        assetType: fileType.scene,
        isSubScene: true,
      }),
      defineCommand({
        scriptString: 'screenFlash',
        autoNext: true,
        parseContent: (raw, ctx) => (ctx.hasColon ? raw : ''),
      }),
    ]);

    const after = parser.parse(
      [
        'mygo.camera:none -id=007 -scale=1.5 -overlay=vignette.png;',
        'teleport:secret_ending.txt;',
        'screenFlash -duration=200;',
      ].join('\n'),
      't',
      '/t.txt',
    );

    expect(after.sentenceList[0]).toMatchObject({
      command: 'mygo.camera',
      content: 'NONE',
      args: [
        { key: 'id', value: '007' },
        { key: 'scale', value: 1.5 },
        { key: 'overlay', value: './game/tex/vignette.png' },
        { key: 'easing', value: 'easeOut' },
      ],
      sentenceAssets: [
        {
          name: './game/tex/vignette.png',
          url: './game/tex/vignette.png',
          type: fileType.tex,
          lineNumber: 0,
        },
      ],
    });
    expect(after.sentenceList[1]).toMatchObject({
      command: 'teleport',
      content: './game/scene/secret_ending.txt',
      subScene: ['./game/scene/secret_ending.txt'],
    });
    expect(after.subSceneList).toEqual(['./game/scene/secret_ending.txt']);
    expect(after.sentenceList[2]).toMatchObject({
      command: 'screenFlash',
      commandRaw: 'screenFlash',
      content: '',
      args: [
        { key: 'next', value: true },
        { key: 'duration', value: 200 },
      ],
    });
  });

  test('supports multi-plugin extendCommand composition, OffsetRange in parseAst, and legacy numeric command normalization', async () => {
    const { normalizeLegacyCommandId } = await import('../src/index');
    expect(normalizeLegacyCommandId(0)).toBe('say');
    expect(normalizeLegacyCommandId(4)).toBe('playVideo');
    expect(normalizeLegacyCommandId(5)).toBe('pixiPerform');
    expect(normalizeLegacyCommandId(28)).toBe('__comment');
    expect(normalizeLegacyCommandId(36)).toBe('changeFigureDiff');
    expect(normalizeLegacyCommandId(37)).toBe('character');
    expect(normalizeLegacyCommandId('mygo.custom')).toBe('mygo.custom');

    const parser = new SceneParser(
      () => {},
      prefixedSetter,
      ADD_NEXT_ARG_LIST,
      SCRIPT_CONFIG,
    );
    parser
      .extendCommand('changeFigure', {
        argsSchema: [{ key: 'slotCode', type: 'string' }],
      })
      .extendCommand('changeFigure', {
        parseArgs: (args) => [...args, { key: 'injectedByB', value: true }],
      });

    const parsed = parser.parse(
      'changeFigure:anon.jsonl -slotCode=001;',
      'ext',
      '/ext.txt',
    );
    expect(parsed.sentenceList[0].args).toEqual([
      { key: 'slotCode', value: '001' },
      { key: 'injectedByB', value: true },
    ]);

    const rawScript = 'say:hi -v1.ogg;\nchangeBg:bg.png -next;';
    const ast = parser.parseAst(rawScript);
    expect(
      rawScript.slice(ast[0].range.startOffset, ast[0].range.endOffset),
    ).toBe('say:hi -v1.ogg;');
    expect(
      rawScript.slice(
        ast[0].args[0].range.startOffset,
        ast[0].args[0].range.endOffset,
      ),
    ).toBe(' -v1.ogg');
    expect(
      rawScript.slice(ast[1].range.startOffset, ast[1].range.endOffset),
    ).toBe('changeBg:bg.png -next;');
  });
});
