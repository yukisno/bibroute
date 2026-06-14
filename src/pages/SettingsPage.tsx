// src/pages/SettingsPage.tsx
import React from 'react';
import Typography from '@mui/material/Typography';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import TextField from '@mui/material/TextField';
import FormControl from '@mui/material/FormControl';
import InputLabel from '@mui/material/InputLabel';
import Select from '@mui/material/Select';
import MenuItem from '@mui/material/MenuItem';
import Autocomplete from '@mui/material/Autocomplete';
import Box from '@mui/material/Box';
import Link from '@mui/material/Link';
import Alert from '@mui/material/Alert';
import Switch from '@mui/material/Switch';
import FormControlLabel from '@mui/material/FormControlLabel';
import Divider from '@mui/material/Divider';
import { useSettingsStore, LlmProvider } from '../stores/settingsStore';

export const SettingsPage: React.FC = () => {
  const {
    openAlexEmail,
    openAlexApiKey,
    llmProvider,
    llmApiKey,
    llmModelName,
    setOpenAlexEmail,
    setOpenAlexApiKey,
    setLlmProvider,
    setLlmApiKey,
    setLlmModelName,
    llmEndpoint,
    setLlmEndpoint,
    llmAzureEndpoint,
    setLlmAzureEndpoint,
    llmAzureDeployment,
    setLlmAzureDeployment,
    llmAzureApiVersion,
    setLlmAzureApiVersion,
    llmRequestInterval,
    setLlmRequestInterval,
    useConsolidationLlm,
    consolidationLlmProvider,
    consolidationLlmApiKey,
    consolidationLlmModelName,
    consolidationLlmEndpoint,
    consolidationLlmAzureEndpoint,
    consolidationLlmAzureDeployment,
    consolidationLlmAzureApiVersion,
    setUseConsolidationLlm,
    setConsolidationLlmProvider,
    setConsolidationLlmApiKey,
    setConsolidationLlmModelName,
    setConsolidationLlmEndpoint,
    setConsolidationLlmAzureEndpoint,
    setConsolidationLlmAzureDeployment,
    setConsolidationLlmAzureApiVersion,
    llmConcurrency,
    setLlmConcurrency,
  } = useSettingsStore();

  const getModelOptions = (provider: LlmProvider) => {
    switch (provider) {
      case 'openai': return ['gpt-4o', 'gpt-4o-mini', 'gpt-4-turbo', 'gpt-3.5-turbo'];
      case 'azure': return ['gpt-4o', 'gpt-4o-mini', 'gpt-4-turbo'];
      case 'gemini': return ['gemini-2.5-flash', 'gemini-1.5-flash', 'gemini-1.5-pro'];
      case 'ollama': return ['qwen3.5:0.8b', 'qwen3.5:4b', 'qwen3.5:9b', 'qwen2.5:7b', 'qwen2.5:14b', 'qwen:4b', 'qwen:7b', 'llama3', 'mistral'];
      case 'custom': return ['local-model'];
      default: return [];
    }
  };

  return (
    <Box sx={{ maxWidth: 800, mx: 'auto' }}>
      <Typography variant="h4" sx={{ fontWeight: 700, mb: 3, fontFamily: 'Outfit, sans-serif' }}>
        システム設定
      </Typography>

      {/* OpenAlex Settings */}
      <Card sx={{ mb: 4 }}>
        <CardContent sx={{ p: 3 }}>
          <Typography variant="h6" sx={{ fontWeight: 700, mb: 1 }}>
            OpenAlex API 設定
          </Typography>
          <Typography variant="body2" sx={{ color: 'text.secondary', mb: 3 }}>
            文献情報を収集するためにOpenAlex APIを使用します。Polite Poolを利用するためにメールアドレスを入力してください。また、無償のAPI Keyをお持ちの場合は、レート制限が緩和されます。
          </Typography>

          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
            <TextField
              label="連絡先メールアドレス (Polite Pool用)"
              variant="outlined"
              fullWidth
              value={openAlexEmail}
              onChange={(e) => setOpenAlexEmail(e.target.value)}
              placeholder="your-email@example.com"
              helperText="入力するとOpenAlexのPolite Pool（高速・優先キュー）でAPIが実行されます。"
            />

            <TextField
              label="OpenAlex API Key (オプション)"
              variant="outlined"
              type="password"
              fullWidth
              value={openAlexApiKey}
              onChange={(e) => setOpenAlexApiKey(e.target.value)}
              placeholder="APIキーを入力"
              helperText={
                <span>
                  APIキーはブラウザにローカルに保存されます。取得は{' '}
                  <Link
                    href="https://openalex.org/settings/api"
                    target="_blank"
                    rel="noopener"
                    sx={{ color: 'secondary.main', fontWeight: 600 }}
                  >
                    OpenAlex Settings
                  </Link>{' '}
                  から行えます。
                </span>
              }
            />
          </Box>
        </CardContent>
      </Card>

      {/* LLM Settings */}
      <Card>
        <CardContent sx={{ p: 3 }}>
          <Typography variant="h6" sx={{ fontWeight: 700, mb: 1 }}>
            AI アシスタント設定 (LLM)
          </Typography>
          <Typography variant="body2" sx={{ color: 'text.secondary', mb: 3 }}>
            文献のクラスタラベル自動生成やパラダイムシフトの推定に使用するLLMのAPI設定です。キーはすべてお使いのブラウザ（localStorage）に安全に保存され、直接各プロバイダのAPIに送信されます。
          </Typography>

          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
            <FormControl fullWidth>
              <InputLabel id="llm-provider-label">プロバイダー</InputLabel>
              <Select
                labelId="llm-provider-label"
                value={llmProvider}
                label="プロバイダー"
                onChange={(e) => setLlmProvider(e.target.value as LlmProvider)}
              >
                <MenuItem value="openai">OpenAI (ChatGPT)</MenuItem>
                <MenuItem value="azure">Azure OpenAI</MenuItem>
                <MenuItem value="custom">OpenAI互換エンドポイント (Custom)</MenuItem>
                <MenuItem value="gemini">Google Gemini</MenuItem>
                <MenuItem value="ollama">Ollama (ローカルLLM)</MenuItem>
              </Select>
            </FormControl>

            {llmProvider !== 'ollama' && (
              <TextField
                label="API Key"
                variant="outlined"
                type="password"
                fullWidth
                value={llmApiKey}
                onChange={(e) => setLlmApiKey(e.target.value)}
                placeholder="APIキーを入力"
                helperText={llmProvider === 'custom' ? "ローカルの互換サーバーの場合、任意のダミー文字列でも動作する場合があります。" : ""}
              />
            )}

            {llmProvider === 'azure' && (
              <>
                <TextField
                  label="Azure エンドポイント"
                  variant="outlined"
                  fullWidth
                  value={llmAzureEndpoint}
                  onChange={(e) => setLlmAzureEndpoint(e.target.value)}
                  placeholder="https://YOUR_RESOURCE_NAME.openai.azure.com/"
                  helperText="Azure OpenAI リソースのベースURL"
                />
                <TextField
                  label="デプロイメント名"
                  variant="outlined"
                  fullWidth
                  value={llmAzureDeployment}
                  onChange={(e) => setLlmAzureDeployment(e.target.value)}
                  placeholder="gpt-4o-mini-deployment"
                  helperText="Azure 上でデプロイしたモデルの名前"
                />
                <TextField
                  label="API バージョン"
                  variant="outlined"
                  fullWidth
                  value={llmAzureApiVersion}
                  onChange={(e) => setLlmAzureApiVersion(e.target.value)}
                  placeholder="2025-04-01-preview"
                  helperText="使用するAzure APIのバージョン"
                />
              </>
            )}

            {(llmProvider === 'ollama' || llmProvider === 'custom') && (
              <TextField
                label="API エンドポイント"
                variant="outlined"
                fullWidth
                value={llmEndpoint}
                onChange={(e) => setLlmEndpoint(e.target.value)}
                placeholder={llmProvider === 'ollama' ? "http://localhost:11434/api/generate" : "http://localhost:1234/v1"}
                helperText={llmProvider === 'ollama' 
                  ? "OllamaのGenerate APIのエンドポイントURLを指定します。ローカル実行時はCORSエラーにご注意ください。"
                  : "OpenAI互換サーバーのベースURLを指定します（vLLMやLM Studio等）。"}
              />
            )}

            <Autocomplete
              freeSolo
              options={getModelOptions(llmProvider)}
              value={llmModelName}
              onInputChange={(_, newValue) => setLlmModelName(newValue)}
              renderInput={(params) => (
                <TextField
                  {...params}
                  label="使用するモデル名"
                  variant="outlined"
                  placeholder={llmProvider === 'openai' ? 'gpt-4o-mini' : llmProvider === 'gemini' ? 'gemini-2.5-flash' : 'qwen2.5:7b'}
                  helperText="使用するモデルの識別子を入力または選択します（例: gpt-4o, gemini-2.5-flash, qwen3.5:7b 等）"
                />
              )}
            />

            <TextField
              label="リクエスト間隔 (ミリ秒)"
              variant="outlined"
              type="number"
              fullWidth
              value={llmRequestInterval}
              onChange={(e) => setLlmRequestInterval(Number(e.target.value))}
              helperText="APIのレート制限（Rate Limit）を回避するための待機時間です。無料枠の制限を考慮して設定してください。"
            />

            <TextField
              label="並列処理数 (Concurrency)"
              variant="outlined"
              type="number"
              fullWidth
              value={llmConcurrency}
              onChange={(e) => setLlmConcurrency(Number(e.target.value))}
              slotProps={{ htmlInput: { min: 1, max: 20 } }}
              helperText="個別分析を並列で実行する数です。Ollamaを使用する場合、VRAMやOLLAMA_NUM_PARALLELの設定に合わせて調整してください（デフォルト: 1）。"
            />

            <Divider sx={{ my: 2 }} />

            <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>
              キーワード統合用 LLM (Consolidation LLM)
            </Typography>
            <Typography variant="body2" sx={{ color: 'text.secondary', mb: 1 }}>
              分析後のキーワード統合（リフレーズ処理）では、より高い推論能力（GPT-4o, Gemini Proなど）を使用することをお勧めします。
            </Typography>

            <FormControlLabel
              control={
                <Switch
                  checked={!useConsolidationLlm}
                  onChange={(e) => setUseConsolidationLlm(!e.target.checked)}
                  color="secondary"
                />
              }
              label="文献分析用LLMと同じ設定を使用する"
            />

            {useConsolidationLlm && (
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3, mt: 2, pl: 2, borderLeft: '2px solid rgba(148, 163, 184, 0.2)' }}>
                <FormControl fullWidth>
                  <InputLabel id="consolidation-llm-provider-label">統合用プロバイダー</InputLabel>
                  <Select
                    labelId="consolidation-llm-provider-label"
                    value={consolidationLlmProvider}
                    label="統合用プロバイダー"
                    onChange={(e) => setConsolidationLlmProvider(e.target.value as LlmProvider)}
                  >
                    <MenuItem value="openai">OpenAI (ChatGPT)</MenuItem>
                    <MenuItem value="azure">Azure OpenAI</MenuItem>
                    <MenuItem value="custom">OpenAI互換エンドポイント (Custom)</MenuItem>
                    <MenuItem value="gemini">Google Gemini</MenuItem>
                    <MenuItem value="ollama">Ollama (ローカルLLM)</MenuItem>
                  </Select>
                </FormControl>

                {consolidationLlmProvider !== 'ollama' && (
                  <TextField
                    label="統合用 API Key"
                    variant="outlined"
                    type="password"
                    fullWidth
                    value={consolidationLlmApiKey}
                    onChange={(e) => setConsolidationLlmApiKey(e.target.value)}
                    placeholder="APIキーを入力"
                  />
                )}

                {consolidationLlmProvider === 'azure' && (
                  <>
                    <TextField
                      label="統合用 Azure エンドポイント"
                      variant="outlined"
                      fullWidth
                      value={consolidationLlmAzureEndpoint}
                      onChange={(e) => setConsolidationLlmAzureEndpoint(e.target.value)}
                      placeholder="https://YOUR_RESOURCE_NAME.openai.azure.com/"
                    />
                    <TextField
                      label="統合用 デプロイメント名"
                      variant="outlined"
                      fullWidth
                      value={consolidationLlmAzureDeployment}
                      onChange={(e) => setConsolidationLlmAzureDeployment(e.target.value)}
                      placeholder="gpt-4o-deployment"
                    />
                    <TextField
                      label="統合用 API バージョン"
                      variant="outlined"
                      fullWidth
                      value={consolidationLlmAzureApiVersion}
                      onChange={(e) => setConsolidationLlmAzureApiVersion(e.target.value)}
                      placeholder="2025-04-01-preview"
                    />
                  </>
                )}

                {(consolidationLlmProvider === 'ollama' || consolidationLlmProvider === 'custom') && (
                  <TextField
                    label="統合用 API エンドポイント"
                    variant="outlined"
                    fullWidth
                    value={consolidationLlmEndpoint}
                    onChange={(e) => setConsolidationLlmEndpoint(e.target.value)}
                    placeholder={consolidationLlmProvider === 'ollama' ? "http://localhost:11434/api/generate" : "http://localhost:1234/v1"}
                  />
                )}

                <Autocomplete
                  freeSolo
                  options={getModelOptions(consolidationLlmProvider)}
                  value={consolidationLlmModelName}
                  onInputChange={(_, newValue) => setConsolidationLlmModelName(newValue)}
                  renderInput={(params) => (
                    <TextField
                      {...params}
                      label="統合用モデル名"
                      variant="outlined"
                      placeholder={consolidationLlmProvider === 'openai' ? 'gpt-4o' : consolidationLlmProvider === 'gemini' ? 'gemini-2.5-flash' : 'qwen2.5:7b'}
                      helperText="高い推論能力を持つモデル（gpt-4o, gemini-2.5-flash 等）を推奨します。"
                    />
                  )}
                />
              </Box>
            )}
          </Box>
        </CardContent>
      </Card>

      <Alert severity="info" sx={{ mt: 4, borderRadius: 3, backgroundColor: 'rgba(129, 140, 248, 0.05)', color: '#a5b4fc', border: '1px solid rgba(129, 140, 248, 0.2)' }}>
        すべての設定は即座に反映され、お使いのブラウザに保存されます。サーバーへ送信されることはありません。
      </Alert>
    </Box>
  );
};
