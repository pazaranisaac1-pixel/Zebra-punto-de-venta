const capacitorConfig = {
  appId: 'com.zebrapos.tc22',
  appName: 'ZebraPOS TC22',
  webDir: 'dist',
  android: {
    allowMixedContent: true,
    captureInput: true,
  },
  server: {
    cleartext: true,
    androidScheme: 'http',
  },
};

export default capacitorConfig;
