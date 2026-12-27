import { StrictMode } from 'react';
import ReactDOM from 'react-dom';
import i18n from 'i18next';
import { initReactI18next, Trans } from 'react-i18next';
import { Provider } from 'react-redux';
import App from './App';
import './index.scss';
import './assets/style/animation.scss';
import 'modern-css-reset/dist/reset.min.css';
import { defaultLanguage, i18nTranslationResources, language } from './config/language';
import { initializeScript } from './Core/initializeScript';
import { captureAndLockElectronBridge } from './Core/integration/steamIntegration';
import { registerBuiltInScreens } from './screens/screenRegistry';
import { STAGE_BUILTIN_SCREENS } from './screens/stage';
import { installGlobalPluginSdk } from './sdk/globalPluginSdk';
import { installGlobalUiSdk } from './sdk/globalUiSdk';
import { webgalStore } from './store/store';

captureAndLockElectronBridge();
installGlobalUiSdk();
installGlobalPluginSdk();
registerBuiltInScreens(STAGE_BUILTIN_SCREENS);

void i18n
  .use(initReactI18next)
  .init({
    resources: i18nTranslationResources || {},
    lng: language[defaultLanguage] || 'zhCn',
    fallbackLng: 'zhCn',
    interpolation: {
      escapeValue: false,
    },
  })
  .then(() => {
    console.log('WebGAL i18n Ready!');
    return initializeScript(() => {
      // eslint-disable-next-line react/no-deprecated
      ReactDOM.render(
        <StrictMode>
          <Trans>
            <Provider store={webgalStore}>
              <App />
            </Provider>
          </Trans>
        </StrictMode>,
        document.querySelector('#root'),
      );
    });
  });
