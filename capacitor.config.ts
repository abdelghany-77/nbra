export interface CapacitorConfig {
  appId: string;
  appName: string;
  webDir: string;
  server?: {
    androidScheme?: 'http' | 'https';
    cleartext?: boolean;
  };
  android?: {
    backgroundColor?: string;
    allowMixedContent?: boolean;
  };
  plugins?: {
    CapacitorHttp?: {
      enabled: boolean;
    };
    SystemBars?: {
      insetsHandling?: 'native' | 'css' | 'disable';
      style?: 'DARK' | 'LIGHT' | 'DEFAULT';
      hidden?: boolean;
    };
  };
}

const config: CapacitorConfig = {
  appId: 'com.nabra.vocalplayer',
  appName: 'Nabra',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
    cleartext: false,
  },
  android: {
    backgroundColor: '#0B0B14',
    allowMixedContent: false,
  },
  plugins: {
    CapacitorHttp: {
      enabled: true,
    },
    SystemBars: {
      insetsHandling: 'native',
      style: 'DARK',
      hidden: false,
    },
  },
};

export default config;
