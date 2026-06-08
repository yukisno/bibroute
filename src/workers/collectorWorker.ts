import { runCollection, CollectorConfig } from '../services/openalex/collector';

self.onmessage = async (e: MessageEvent<CollectorConfig>) => {
  const config = e.data;

  if (!config || !config.projectId) {
    self.postMessage({
      status: 'error',
      message: '不正な収集設定です。',
    });
    return;
  }

  await runCollection(config, (progress) => {
    self.postMessage(progress);
  });
};
