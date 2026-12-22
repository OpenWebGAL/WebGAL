/// <reference types="vite/client" />

declare module '@webgal/ui-sdk' {
  type WebgalUiSdk = import('./webgal-ui-sdk').WebgalUiSdk;
  const sdk: WebgalUiSdk;
  export default sdk;
  export const version: string;
  export const emotion: WebgalUiSdk['emotion'];
  export const icons: WebgalUiSdk['icons'];
  export const resolveAssetUrl: WebgalUiSdk['resolveAssetUrl'];
  export const resolveScreenAssetUrl: WebgalUiSdk['resolveScreenAssetUrl'];
  export const renderRichText: WebgalUiSdk['renderRichText'];
  export const renderRichTextLines: WebgalUiSdk['renderRichTextLines'];
  export const parseRichTextLines: WebgalUiSdk['parseRichTextLines'];
  export const useScreenParts: WebgalUiSdk['useScreenParts'];
}

declare module '@icon-park/react' {
  type UiSdkIcons = import('./webgal-ui-sdk').UiSdkIcons;
  type UiIconComponent = import('./webgal-ui-sdk').UiIconComponent;
  const icons: UiSdkIcons;
  export default icons;
  export const Acoustic: UiIconComponent;
  export const AlignTextLeftOne: UiIconComponent;
  export const Attention: UiIconComponent;
  export const CheckOne: UiIconComponent;
  export const Close: UiIconComponent;
  export const CloseSmall: UiIconComponent;
  export const ConnectionPointTwo: UiIconComponent;
  export const DoubleDown: UiIconComponent;
  export const DoubleRight: UiIconComponent;
  export const DoubleUp: UiIconComponent;
  export const Down: UiIconComponent;
  export const FolderOpen: UiIconComponent;
  export const FullScreen: UiIconComponent;
  export const GoEnd: UiIconComponent;
  export const GoStart: UiIconComponent;
  export const HamburgerButton: UiIconComponent;
  export const Home: UiIconComponent;
  export const Info: UiIconComponent;
  export const Left: UiIconComponent;
  export const Lock: UiIconComponent;
  export const Logout: UiIconComponent;
  export const Music: UiIconComponent;
  export const MusicList: UiIconComponent;
  export const OffScreen: UiIconComponent;
  export const Pause: UiIconComponent;
  export const PauseOne: UiIconComponent;
  export const Picture: UiIconComponent;
  export const Play: UiIconComponent;
  export const PlayOne: UiIconComponent;
  export const PreviewCloseOne: UiIconComponent;
  export const PreviewOpen: UiIconComponent;
  export const ReplayMusic: UiIconComponent;
  export const Return: UiIconComponent;
  export const Right: UiIconComponent;
  export const Save: UiIconComponent;
  export const SettingTwo: UiIconComponent;
  export const SquareSmall: UiIconComponent;
  export const Theme: UiIconComponent;
  export const Translate: UiIconComponent;
  export const TreeDiagram: UiIconComponent;
  export const Unlock: UiIconComponent;
  export const Up: UiIconComponent;
  export const VolumeMute: UiIconComponent;
  export const VolumeNotice: UiIconComponent;
  export const VolumeSmall: UiIconComponent;
}
