/* eslint-disable @typescript-eslint/no-explicit-any */
import React, { useState, useEffect } from 'react';
import { Card, CardContent, Typography, Box, Button, CircularProgress, Alert, LinearProgress, TextField, Accordion, AccordionSummary, AccordionDetails, FormControlLabel, Checkbox, Stepper, Step, StepLabel } from '@mui/material';
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import { useSettingsStore } from '../../stores/settingsStore';
import { useProjectStore } from '../../stores/projectStore';
import { useSankeyStore } from '../../stores/sankeyStore';
import { LabelGenerator } from '../../services/llm/labelGenerator';
import { TaxonomyConsolidator } from '../../services/llm/taxonomyConsolidator';
import { TaxonomyConfig } from '../../services/llm/types';
import { db } from '../../db/db';

export const LabelEditor: React.FC = () => {
  const { 
    llmProvider, 
    llmApiKey, 
    llmModelName, 
    llmEndpoint,
    llmConcurrency,
    activeProjectId,
    useConsolidationLlm,
    consolidationLlmProvider,
    consolidationLlmApiKey,
    consolidationLlmModelName,
    consolidationLlmEndpoint
  } = useSettingsStore();
  const { works, updateWork, updateDynamicTaxonomy } = useProjectStore();
  const { setLabelType } = useSankeyStore();
  
  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [progressMsg, setProgressMsg] = useState<string>('');
  const [progressPercent, setProgressPercent] = useState<number>(0);
  const [skipAnalyzed, setSkipAnalyzed] = useState<boolean>(true);
  const [reanalyzeUnknowns, setReanalyzeUnknowns] = useState<boolean>(true);
  const [useFastClustering, setUseFastClustering] = useState<boolean>(false);
  const [isConsolidating, setIsConsolidating] = useState(false);
  const [isAutoRunning, setIsAutoRunning] = useState(false);
  
  // Pipeline state: 0=Idle, 1=Analyzing, 2=Consolidating Domains, 3=Tasks, 4=Methods, 5=Done
  const [pipelineStep, setPipelineStep] = useState<number>(0);
  
  // Taxonomy Config State
  const [domainPrompt, setDomainPrompt] = useState('対象領域、ドメイン、分野 (例: 医療、金融、CV、NLPなど)');
  const [taskPrompt, setTaskPrompt] = useState('解決するタスク、目的、課題 (例: 画像分類、異常検知、レビュー調査)');
  const [methodPrompt, setMethodPrompt] = useState('使用している主要な手法、アルゴリズム (例: Transformer、CNN、SVM、アンケート)');
  
  // Glossary State
  const [glossaryJson, setGlossaryJson] = useState('{\n  "domains": {},\n  "tasks": {},\n  "methods": {}\n}');

  useEffect(() => {
    if (activeProjectId) {
      db.projects.get(activeProjectId).then(p => {
        if (p?.glossary) {
          setGlossaryJson(JSON.stringify(p.glossary, null, 2));
        } else {
          setGlossaryJson('{\n  "domains": {},\n  "tasks": {},\n  "methods": {}\n}');
        }
      });
    }
  }, [activeProjectId]);

  const handleSaveGlossary = async () => {
    try {
      const parsed = JSON.parse(glossaryJson);
      if (activeProjectId) {
        await useProjectStore.getState().updateGlossary(activeProjectId, parsed);
        alert('事前定義辞書（Glossary）を保存しました。');
      }
    } catch (e: unknown) {
      alert('JSONの形式が不正です。正しいJSONフォーマットで入力してください。');
      console.error(e);
    }
  };

  const handleAutoGenerateGlossary = () => {
    if (works.length === 0) {
      alert('文献がありません。');
      return;
    }
    
    const newGlossary = {
      domains: {} as Record<string, string[]>,
      tasks: {} as Record<string, string[]>,
      methods: {} as Record<string, string[]>
    };

    let count = 0;
    works.forEach(w => {
      if (w.llmAnalysis) {
        const d = w.llmAnalysis.domain;
        const t = w.llmAnalysis.task;
        const m = w.llmAnalysis.method;
        
        if (d && d !== 'Unknown' && d !== 'Error') {
          if (!newGlossary.domains[d]) newGlossary.domains[d] = [d];
          count++;
        }
        if (t && t !== 'Unknown' && t !== 'Error') {
          if (!newGlossary.tasks[t]) newGlossary.tasks[t] = [t];
          count++;
        }
        if (m && m !== 'Unknown' && m !== 'Error') {
          if (!newGlossary.methods[m]) newGlossary.methods[m] = [m];
          count++;
        }
      }
    });

    if (count === 0) {
      alert('分析済みの結果（UnknownやError以外）が見つかりませんでした。');
      return;
    }

    setGlossaryJson(JSON.stringify(newGlossary, null, 2));
    alert('既存の分析結果から辞書データを自動生成しました。内容を確認し、「辞書を保存」をクリックして反映させてください。');
  };

  const handleGenerate = async () => {
    if (llmProvider !== 'ollama' && !llmApiKey) {
      setError('設定画面でLLMのAPIキーを設定してください。');
      return;
    }
    
    setError(null);
    setIsGenerating(true);
    setProgressMsg('処理を開始します...');
    setProgressPercent(0);
    setPipelineStep(1);

    try {
      let currentDynamicTaxonomy = { domains: [], tasks: [], methods: [] };
      let currentGlossary = undefined;
      if (activeProjectId) {
        const p = await db.projects.get(activeProjectId);
        if (p?.dynamicTaxonomy) {
          currentDynamicTaxonomy = p.dynamicTaxonomy as any;
        }
        if (p?.glossary) {
          currentGlossary = p.glossary as any;
        }
      }

      const taxonomy: TaxonomyConfig = {
        domainPrompt,
        taskPrompt,
        methodPrompt,
        dynamicTaxonomy: currentDynamicTaxonomy,
        glossary: currentGlossary
      };

      const worksToAnalyze = skipAnalyzed
        ? works.filter(w => {
            // 未分析、またはErrorの場合は常に再分析対象
            if (!w.llmAnalysis || w.llmAnalysis.domain === 'Error') return true;
            
            // オプションがONの場合、1つでもUnknownがあれば再分析対象に含める
            if (reanalyzeUnknowns) {
              return w.llmAnalysis.domain === 'Unknown' || 
                     w.llmAnalysis.task === 'Unknown' || 
                     w.llmAnalysis.method === 'Unknown';
            }
            return false;
          })
        : works;

      if (worksToAnalyze.length === 0) {
        setError('分析対象の文献がありません。（すべて分析済みです）');
        setIsGenerating(false);
        return;
      }

      const progressCb = (current: number, total: number, message: string) => {
        setProgressMsg(message);
        setProgressPercent((current / total) * 100);
      };

      const completeCb = async (assignment: any, currentTaxonomy: any) => {
        if (activeProjectId) {
          await updateWork(activeProjectId, assignment.workId, { llmAnalysis: assignment.analysis });
          await updateDynamicTaxonomy(activeProjectId, currentTaxonomy);
        }
      };

      const assignments = useFastClustering 
        ? await LabelGenerator.analyzeByClusters(
            llmProvider as any, 
            { apiKey: llmApiKey, modelName: llmModelName, endpoint: llmEndpoint, concurrency: llmConcurrency },
            taxonomy,
            worksToAnalyze,
            progressCb,
            completeCb
          )
        : await LabelGenerator.analyzeWorks(
            llmProvider as any, 
            { apiKey: llmApiKey, modelName: llmModelName, endpoint: llmEndpoint, concurrency: llmConcurrency },
            taxonomy,
            worksToAnalyze,
            progressCb,
            completeCb
          );

      if (activeProjectId && assignments.length > 0) {
        // Auto switch to Hierarchy view
        setLabelType('llm_hierarchy');
      }
    } catch (err: unknown) {
      const errorMessage = err instanceof Error ? err.message : String(err);
      setError(errorMessage || '分析に失敗しました');
      setPipelineStep(0);
      throw err; // Re-throw for auto-pipeline
    } finally {
      setIsGenerating(false);
    }
  };

  const handleConsolidate = async () => {
    const targetProvider = useConsolidationLlm ? consolidationLlmProvider : llmProvider;
    const targetApiKey = useConsolidationLlm ? consolidationLlmApiKey : llmApiKey;
    const targetModelName = useConsolidationLlm ? consolidationLlmModelName : llmModelName;
    const targetEndpoint = useConsolidationLlm ? consolidationLlmEndpoint : llmEndpoint;

    if (targetProvider !== 'ollama' && !targetApiKey) {
      setError('設定画面で統合用LLMのAPIキーを設定してください。');
      return;
    }
    if (!activeProjectId) return;

    setError(null);
    setIsConsolidating(true);
    setProgressMsg('現在のキーワードを収集しています...');
    if (pipelineStep < 2) setPipelineStep(2);

    try {
      const p = await db.projects.get(activeProjectId);
      let dt = p?.dynamicTaxonomy;
      
      // If dynamic taxonomy is empty (e.g. legacy project), extract it from existing works first
      if (!dt || (dt.domains.length === 0 && dt.tasks.length === 0 && dt.methods.length === 0)) {
        const projectWorks = await db.works.where('projectId').equals(activeProjectId).toArray();
        const dSet = new Set<string>();
        const tSet = new Set<string>();
        const mSet = new Set<string>();
        
        projectWorks.forEach(w => {
          if (w.llmAnalysis) {
            if (w.llmAnalysis.domain && w.llmAnalysis.domain !== 'Unknown' && w.llmAnalysis.domain !== 'Error') dSet.add(w.llmAnalysis.domain);
            if (w.llmAnalysis.task && w.llmAnalysis.task !== 'Unknown' && w.llmAnalysis.task !== 'Error') tSet.add(w.llmAnalysis.task);
            if (w.llmAnalysis.method && w.llmAnalysis.method !== 'Unknown' && w.llmAnalysis.method !== 'Error') mSet.add(w.llmAnalysis.method);
          }
        });

        dt = {
          domains: Array.from(dSet),
          tasks: Array.from(tSet),
          methods: Array.from(mSet)
        };
      }

      if (!dt || (dt.domains.length === 0 && dt.tasks.length === 0 && dt.methods.length === 0)) {
        setError('統合するキーワードがありません。先に分析を実行してください。');
        setIsConsolidating(false);
        return;
      }

      const config = { apiKey: targetApiKey, modelName: targetModelName, endpoint: targetEndpoint };
      
      const progressCb = (current: number, total: number, message: string) => {
        setProgressMsg(message);
        setProgressPercent(total > 0 ? (current / total) * 100 : 0);
      };
      
      setPipelineStep(2);
      setProgressMsg(`領域 (Domains) を統合中... (${targetProvider} / ${targetModelName})`);
      const domainMap = await TaxonomyConsolidator.consolidateLabels(dt.domains, "Domain", 20, targetProvider as any, config, progressCb);
      
      setPipelineStep(3);
      setProgressMsg(`タスク (Tasks) を統合中... (${targetProvider} / ${targetModelName})`);
      const taskMap = await TaxonomyConsolidator.consolidateLabels(dt.tasks, "Task", 20, targetProvider as any, config, progressCb);
      
      setPipelineStep(4);
      setProgressMsg(`手法 (Methods) を統合中... (${targetProvider} / ${targetModelName})`);
      const methodMap = await TaxonomyConsolidator.consolidateLabels(dt.methods, "Method", 20, targetProvider as any, config, progressCb);

      setProgressMsg('統合結果をDBへ適用中...');
      await useProjectStore.getState().consolidateTaxonomy(activeProjectId, {
        domains: domainMap,
        tasks: taskMap,
        methods: methodMap
      });

      alert('キーワードの統合・整理が完了しました。');
      setLabelType('llm_hierarchy');
      setPipelineStep(5);
    } catch (err: unknown) {
      const errorMessage = err instanceof Error ? err.message : String(err);
      setError(errorMessage || '統合処理に失敗しました');
      setPipelineStep(0);
      throw err;
    } finally {
      setIsConsolidating(false);
      setProgressMsg('');
    }
  };

  const handleAutoPipeline = async () => {
    setIsAutoRunning(true);
    setPipelineStep(0);
    try {
      await handleGenerate();
      await handleConsolidate();
    } catch (e: unknown) {
      console.error('Auto pipeline failed', e);
    } finally {
      setIsAutoRunning(false);
    }
  };

  return (
    <Card sx={{ border: '1px solid rgba(148, 163, 184, 0.12)', height: '100%', display: 'flex', flexDirection: 'column' }}>
      <CardContent sx={{ p: 3, flexGrow: 1, display: 'flex', flexDirection: 'column', overflowY: 'auto' }}>
        <Typography variant="h6" sx={{ fontWeight: 700, mb: 2 }}>
          AI 階層的分類 (Domain → Task → Method)
        </Typography>
        
        <Typography variant="body2" sx={{ color: 'text.secondary', mb: 3 }}>
          文献を1件ずつ個別に読み込み、「領域」「タスク」「手法」の3つの観点で構造的に分類します。
        </Typography>

        <Accordion sx={{ mb: 3, boxShadow: 'none', border: '1px solid rgba(0,0,0,0.1)' }}>
          <AccordionSummary expandIcon={<ExpandMoreIcon />}>
            <Typography variant="subtitle2">分類の観点 (Taxonomy) をカスタマイズ</Typography>
          </AccordionSummary>
          <AccordionDetails sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            <Typography variant="caption" color="text.secondary">
              LLMにどういった観点で抽出してほしいかを指示できます。特定の候補（例：「必ず A, B, C のどれかに分類して」）を指定することも可能です。
            </Typography>
            <TextField 
              size="small" 
              label="領域 (Domain) の抽出指示" 
              value={domainPrompt} 
              onChange={e => setDomainPrompt(e.target.value)} 
              fullWidth 
              disabled={isGenerating}
            />
            <TextField 
              size="small" 
              label="タスク (Task) の抽出指示" 
              value={taskPrompt} 
              onChange={e => setTaskPrompt(e.target.value)} 
              fullWidth 
              disabled={isGenerating}
            />
            <TextField 
              size="small" 
              label="手法 (Method) の抽出指示" 
              value={methodPrompt} 
              onChange={e => setMethodPrompt(e.target.value)} 
              fullWidth 
              disabled={isGenerating}
            />
          </AccordionDetails>
        </Accordion>

        <Accordion sx={{ mb: 3, boxShadow: 'none', border: '1px solid rgba(0,0,0,0.1)' }}>
          <AccordionSummary expandIcon={<ExpandMoreIcon />}>
            <Typography variant="subtitle2">事前定義辞書によるルールベース抽出 (Glossary)</Typography>
          </AccordionSummary>
          <AccordionDetails sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            <Typography variant="caption" color="text.secondary">
              LLMを使わず、指定したキーワードが含まれる場合に強制的にラベルを確定させます。エラーやUnknownを削減し、処理を大幅に高速化できます。
            </Typography>
            <TextField 
              multiline
              rows={8}
              size="small" 
              label="Glossary (JSON)" 
              value={glossaryJson} 
              onChange={e => setGlossaryJson(e.target.value)} 
              fullWidth 
              disabled={isGenerating || isAutoRunning}
              slotProps={{ htmlInput: { style: { fontFamily: 'monospace', fontSize: '0.85rem' } } }}
              helperText='例: { "domains": { "NLP": ["Natural Language Processing", "自然言語処理"] } }'
            />
            <Box sx={{ display: 'flex', gap: 2, alignItems: 'center' }}>
              <Button variant="outlined" onClick={handleSaveGlossary} disabled={isGenerating || isAutoRunning}>
                辞書を保存
              </Button>
              <Button variant="text" size="small" onClick={handleAutoGenerateGlossary} disabled={isGenerating || isAutoRunning} color="secondary">
                既存の分析結果から自動生成
              </Button>
            </Box>
          </AccordionDetails>
        </Accordion>

        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1, mb: 2 }}>
          <FormControlLabel
            control={
              <Checkbox 
                checked={skipAnalyzed} 
                onChange={(e) => setSkipAnalyzed(e.target.checked)} 
                disabled={isGenerating || isAutoRunning}
                size="small"
              />
            }
            label={<Typography variant="body2">すでに分析済みの文献（Error以外）をスキップして再開する</Typography>}
          />
          <FormControlLabel
            control={
              <Checkbox 
                checked={reanalyzeUnknowns} 
                onChange={(e) => setReanalyzeUnknowns(e.target.checked)} 
                disabled={isGenerating || isAutoRunning || !skipAnalyzed}
                size="small"
              />
            }
            label={<Typography variant="body2" sx={{ color: !skipAnalyzed ? 'text.disabled' : 'inherit', ml: 3 }}>└ 「Unknown」となっている部分を含む文献も再分析の対象にする</Typography>}
          />
          <FormControlLabel
            control={
              <Checkbox 
                checked={useFastClustering} 
                onChange={(e) => setUseFastClustering(e.target.checked)} 
                disabled={isGenerating || isAutoRunning}
                size="small"
                color="secondary"
              />
            }
            label={
              <Box>
                <Typography variant="body2" sx={{ fontWeight: 'bold' }}>高速クラスタリング分析モード (Transformers.js)</Typography>
                <Typography variant="caption" color="text.secondary">ローカルでAIがAbstractを読んでクラスタリングし、代表文献のみLLMで分析します。劇的に高速化しますが、同じクラスタ内のラベルは同一になります。</Typography>
              </Box>
            }
          />
        </Box>

        <Box sx={{ mb: 4, width: '100%' }}>
          <Stepper activeStep={pipelineStep} alternativeLabel>
            <Step><StepLabel>待機</StepLabel></Step>
            <Step><StepLabel>個別分析</StepLabel></Step>
            <Step><StepLabel>領域の統合</StepLabel></Step>
            <Step><StepLabel>タスクの統合</StepLabel></Step>
            <Step><StepLabel>手法の統合</StepLabel></Step>
          </Stepper>
        </Box>

        <Button
          variant="contained"
          color="primary"
          startIcon={isAutoRunning ? <CircularProgress size={20} color="inherit" /> : <AutoAwesomeIcon />}
          onClick={handleAutoPipeline}
          disabled={isGenerating || isConsolidating || isAutoRunning || works.length === 0}
          fullWidth
          sx={{ mb: 2, fontWeight: 'bold' }}
        >
          {isAutoRunning ? '一括処理中...' : '一括おまかせ実行 (分析 → 統合)'}
        </Button>

        <Box sx={{ display: 'flex', gap: 2, mb: 3 }}>
          <Button
            variant="outlined"
            color="secondary"
            startIcon={isGenerating && !isAutoRunning ? <CircularProgress size={20} color="inherit" /> : null}
            onClick={handleGenerate}
            disabled={isGenerating || isConsolidating || isAutoRunning || works.length === 0}
            fullWidth
          >
            個別分析のみ
          </Button>

          <Button
            variant="outlined"
            color="secondary"
            startIcon={isConsolidating && !isAutoRunning ? <CircularProgress size={20} color="inherit" /> : null}
            onClick={handleConsolidate}
            disabled={isGenerating || isConsolidating || isAutoRunning || works.length === 0}
            fullWidth
          >
            整理・統合のみ
          </Button>
        </Box>

        {(isGenerating || isConsolidating) && (
          <Box sx={{ mb: 3 }}>
            <Typography variant="caption" sx={{ mb: 1, display: 'block', color: 'text.secondary' }}>
              {progressMsg}
            </Typography>
            {(isGenerating || isConsolidating) && <LinearProgress variant="determinate" value={progressPercent} color="secondary" />}
          </Box>
        )}

        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

      </CardContent>
    </Card>
  );
};
