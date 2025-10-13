// @ts-nocheck
/* eslint-disable no-undef */
// Sistema JASS - Just a Sorting System
// Sistema de monitoramento de qualidade de pallets com visualização 3D + Visão

import React, { useState, useEffect, useRef } from 'react';
import { Bell, X, ChevronLeft, ChevronRight, AlertTriangle, Database, Maximize2 } from 'lucide-react';
import Pallet3DModel from './Pallet3DModel';

/**
 * ===================== ESQUEMA ESPERADO DA API =====================
 * GET {apiEndpoint} -> JSON:
 * {
 *   motors?: { id:number, velocity:number, temperature:number }[],
 *   pallets?: { id:number, score:number, problems:string[], timestamp:string|number }[],
 *   historicalData?: {
 *     timestamps?: string[],
 *     ticks?: string[]|number[],
 *     pessimo:number[], ruim:number[], bom:number[], otimo:number[]
 *   },
 *   notifications?: { id:number|string, text:string, read?:boolean, time:string|number }[],
 *   vision?: {
 *     frameUrl?: string,
 *     loads?: { q1?: number, q2?: number, q3?: number, q4?: number },
 *     platform?: { x?: number, y?: number },
 *     vibrationPercent?: number
 *   }
 * }
 * ===================================================================
 */

// Mede a largura disponível do container (usa ResizeObserver)
const useMeasureWidth = () => {
  const ref = React.useRef<HTMLDivElement | null>(null);
  const [width, setWidth] = React.useState(960);
  React.useEffect(() => {
    if (!ref.current) return;
    const ro = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect?.width ?? 960;
      setWidth(Math.max(320, Math.floor(w)));
    });
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return { ref, width };
};

const JASSSystem = () => {
  // loading
  const [loading, setLoading] = useState(true);
  const [loadingProgress, setLoadingProgress] = useState(0);

  // navegação
  const [activeTab, setActiveTab] = useState<'dashboard' | 'analise' | 'sistema'>('analise');
  const [selectedPallet, setSelectedPallet] = useState<number | null>(null);

  // mídia da área de análise
  const [activeMediaTab, setActiveMediaTab] = useState<'model3d' | 'vision'>('model3d');

  // modais/overlays
  const [showExpanded3D, setShowExpanded3D] = useState(false);
  const [showVisionExpanded, setShowVisionExpanded] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const [showDataConfig, setShowDataConfig] = useState(false);
  const notifButtonRef = useRef<HTMLButtonElement | null>(null);
  const notifPanelRef  = useRef<HTMLDivElement  | null>(null);

  // Config de dados
  const [dataSource, setDataSource] = useState<'api' | 'manual'>('api');
  const [apiEndpoint, setApiEndpoint] = useState('http://localhost:8000/api/data');
  const [updateInterval, setUpdateInterval] = useState(2000);
  const [realTimeEnabled, setRealTimeEnabled] = useState(false);

  // Notificações
  const [notifications, setNotifications] = useState<any[]>([]);
  const [unreadNotifications, setUnreadNotifications] = useState(0);

  // Pallets
  const [pallets, setPallets] = useState<any[]>([]);

  // Pesquisa/filtros
  const [searchTerm, setSearchTerm] = useState('');
  const [searchType, setSearchType] = useState<'all' | 'number' | 'datetime'>('all');
  const [qualityFilter, setQualityFilter] = useState<string[]>([]);
  const [showFilters, setShowFilters] = useState(false);

  // Histórico
  const [historicalData, setHistoricalData] = useState<any>({
    timestamps: [],
    pessimo: [], ruim: [], bom: [], otimo: [],
  });

  // Motores (3)
  const [motors, setMotors] = useState([
    { id: 1, velocity: 0, temperature: 0 },
    { id: 2, velocity: 0, temperature: 0 },
    { id: 3, velocity: 0, temperature: 0 },
  ]);

  // ======= Visão computacional (preparado p/ API) =======
  const [vision, setVision] = useState<{
    frameUrl?: string,
    loads: { q1?: number|null, q2?: number|null, q3?: number|null, q4?: number|null },
    platform: { x?: number|null, y?: number|null },
    vibrationPercent?: number|null
  }>({
    frameUrl: '',
    loads: { q1: null, q2: null, q3: null, q4: null },
    platform: { x: null, y: null },
    vibrationPercent: null,
  });

  // Dados manuais (apenas score/problemas/motores; visão é só via API)
  const [manualData, setManualData] = useState({
    palletId: '',
    score: '',
    problemsText: '',
    motors: Array.from({ length: 3 }, () => ({ velocity: '', temperature: '' })),
  });

  // ===== normalização payload =====
  const normalizeApiPayload = (payload: any) => {
    const out: any = {};

    if (Array.isArray(payload?.motors)) {
      out.motors = payload.motors.map((m: any, idx: number) => ({
        id: Number(m?.id ?? idx + 1),
        velocity: Number(m?.velocity ?? 0),
        temperature: Number(m?.temperature ?? 0),
      }));
    }

    if (Array.isArray(payload?.pallets)) {
      out.pallets = payload.pallets.map((p: any) => ({
        id: Number(p?.id ?? 0),
        score: Number(p?.score ?? 0),
        problems: Array.isArray(p?.problems) ? p.problems : [],
        timestamp: p?.timestamp ? new Date(p.timestamp) : new Date(),
      }));
    }

    if (payload?.historicalData) {
      const h = payload.historicalData;
      out.historicalData = {
        timestamps: Array.isArray(h.timestamps) ? h.timestamps : [],
        ticks: Array.isArray(h.ticks) ? h.ticks.map((t: any) => new Date(t)) : undefined,
        pessimo: Array.isArray(h.pessimo) ? h.pessimo.map(Number) : [],
        ruim:    Array.isArray(h.ruim)    ? h.ruim.map(Number)    : [],
        bom:     Array.isArray(h.bom)     ? h.bom.map(Number)     : [],
        otimo:   Array.isArray(h.otimo)   ? h.otimo.map(Number)   : [],
      };
    }

    if (Array.isArray(payload?.notifications)) {
      out.notifications = payload.notifications.map((n: any) => ({
        id: n?.id ?? Date.now(),
        text: String(n?.text ?? ''),
        read: Boolean(n?.read ?? false),
        time: n?.time ? new Date(n.time) : new Date(),
      }));
    }

    if (payload?.vision) {
      const v = payload.vision;
      out.vision = {
        frameUrl: typeof v.frameUrl === 'string' ? v.frameUrl : '',
        loads: {
          q1: Number.isFinite(v?.loads?.q1) ? Number(v.loads.q1) : null,
          q2: Number.isFinite(v?.loads?.q2) ? Number(v.loads.q2) : null,
          q3: Number.isFinite(v?.loads?.q3) ? Number(v.loads.q3) : null,
          q4: Number.isFinite(v?.loads?.q4) ? Number(v.loads.q4) : null,
        },
        platform: {
          x: Number.isFinite(v?.platform?.x) ? Number(v.platform.x) : null,
          y: Number.isFinite(v?.platform?.y) ? Number(v.platform.y) : null,
        },
        vibrationPercent: Number.isFinite(v?.vibrationPercent) ? Number(v.vibrationPercent) : null,
      };
    }

    return out;
  };

  const fetchApiData = async () => {
    try {
      const res = await fetch(apiEndpoint, { method: 'GET' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      const normalized = normalizeApiPayload(json);

      if (normalized.motors) setMotors(normalized.motors);
      if (normalized.pallets) {
        setPallets(normalized.pallets);
        if (selectedPallet == null && normalized.pallets.length > 0) {
          const last = [...normalized.pallets].sort((a, b) => b.id - a.id)[0];
          setSelectedPallet(last.id);
        }
      }
      if (normalized.historicalData) setHistoricalData(normalized.historicalData);
      if (normalized.notifications) {
        setNotifications(normalized.notifications);
        setUnreadNotifications(normalized.notifications.filter((n: any) => !n.read).length);
      }
      if (normalized.vision) {
        setVision((prev) => ({ ...prev, ...normalized.vision }));
      }
    } catch (err) {
      console.warn('Falha ao buscar API:', err);
    }
  };

  // ===== Notificações (som) =====
  const playNotificationSound = (): void => {
    try {
      const AudioContextCtor = (window as any).AudioContext || (window as any).webkitAudioContext;
      if (!AudioContextCtor) return;
      const audioContext = new AudioContextCtor();
      const BASE_FREQ = 1800, ATTACK = 0.006, DECAY = 0.05, PARTIAL_RATIO = 2.2, FM_RATE = 0.5, FM_DEPTH = 550, MASTER_GAIN = 0.25;
      const start = audioContext.currentTime;
      const compressor = audioContext.createDynamicsCompressor();
      compressor.threshold.value = -18;
      compressor.knee.value = 8;
      compressor.ratio.value = 4;
      compressor.attack.value = 0.003;
      compressor.release.value = 0.15;
      const master = audioContext.createGain();
      master.gain.value = MASTER_GAIN;
      compressor.connect(master);
      master.connect(audioContext.destination);
      const amp = audioContext.createGain();
      amp.gain.setValueAtTime(0.0001, start);
      amp.gain.exponentialRampToValueAtTime(1.0, start + ATTACK);
      amp.gain.exponentialRampToValueAtTime(0.0001, start + DECAY);
      amp.connect(compressor);
      const carrier = audioContext.createOscillator();
      carrier.type = 'sine';
      carrier.frequency.setValueAtTime(BASE_FREQ, start);
      carrier.frequency.exponentialRampToValueAtTime(BASE_FREQ * 0.72, start + DECAY);
      carrier.connect(amp);
      const partial = audioContext.createOscillator();
      partial.type = 'sine';
      partial.frequency.setValueAtTime(BASE_FREQ * PARTIAL_RATIO, start);
      partial.frequency.exponentialRampToValueAtTime(BASE_FREQ * 1.6, start + DECAY);
      const partialGain = audioContext.createGain();
      partialGain.gain.value = 0.35;
      partial.connect(partialGain);
      partialGain.connect(amp);
      const mod = audioContext.createOscillator();
      mod.type = 'sine';
      mod.frequency.setValueAtTime(BASE_FREQ * FM_RATE, start);
      const modGain = audioContext.createGain();
      modGain.gain.value = FM_DEPTH;
      mod.connect(modGain);
      modGain.connect(carrier.frequency);
      carrier.start(start); partial.start(start); mod.start(start);
      const stopAt = start + DECAY + 0.05;
      carrier.stop(stopAt); partial.stop(stopAt); mod.stop(stopAt);
      setTimeout(() => audioContext.close().catch(() => {}), (DECAY + 0.2) * 1000);
    } catch {}
  };

  const markAsRead = (notifId) => {
    setNotifications(prev => prev.map(notif => notif.id === notifId ? { ...notif, read: true } : notif));
    setUnreadNotifications(prev => Math.max(0, prev - 1));
  };
  const clearAllNotifications = () => { setNotifications([]); setUnreadNotifications(0); };
  const handleNotificationClick = (notif) => {
    if (!notif.read) markAsRead(notif.id);
    if (notif.text?.match(/(Motor|Manutenção|Hexapod)/i)) setActiveTab('sistema');
    if (notif.text?.match(/pallet/i)) {
      const m = notif.text.match(/Pallet\s+(\d+)/i);
      if (m) { setSelectedPallet(parseInt(m[1], 10)); setActiveTab('analise'); }
    }
    setShowNotifications(false);
  };
  const addNotification = (text) => {
    const newNotif = { id: Date.now(), text, read: false, time: new Date() };
    setNotifications(prev => [newNotif, ...prev]);
    setUnreadNotifications(prev => prev + 1);
    playNotificationSound();
  };

  // Pré-preenche manual
  const prefillManualFromCurrent = () => {
    const p = pallets.find(p => p.id === selectedPallet) || null;
    setManualData({
      palletId: String(selectedPallet ?? ''),
      score: String(p?.score ?? ''),
      problemsText: Array.isArray(p?.problems) ? p.problems.join(', ') : '',
      motors: motors.map(m => ({
        velocity: Number.isFinite(m.velocity) ? String(Math.round(m.velocity)) : '',
        temperature: Number.isFinite(m.temperature) ? String(Math.round(m.temperature)) : '',
      })),
    });
  };

  // click-fora dos toasts
  useEffect(() => {
    if (!showNotifications) return;
    const onWindowClick = (ev: MouseEvent) => {
      const target = ev.target as Node | null;
      const insidePanel = !!notifPanelRef.current?.contains(target as Node);
      const onButton    = !!notifButtonRef.current?.contains(target as Node);
      if (!insidePanel && !onButton) setShowNotifications(false);
    };
    window.addEventListener('click', onWindowClick);
    return () => window.removeEventListener('click', onWindowClick);
  }, [showNotifications]);

  // Loading splash
  useEffect(() => {
    if (loading) {
      const interval = setInterval(() => {
        setLoadingProgress(prev => {
          if (prev >= 100) { setLoading(false); return 100; }
          return prev + 20;
        });
      }, 200);
      return () => clearInterval(interval);
    }
  }, [loading]);

  // Fetch inicial + polling
  useEffect(() => { if (dataSource === 'api') fetchApiData(); }, [dataSource, apiEndpoint]);
  useEffect(() => {
    if (dataSource !== 'api' || !realTimeEnabled) return;
    const t = setInterval(fetchApiData, Math.max(500, updateInterval || 2000));
    return () => clearInterval(t);
  }, [dataSource, realTimeEnabled, updateInterval, apiEndpoint]);

  // Manual
  const handleManualMotorChange = (i, field, value) => {
    setManualData(prev => {
      const next = { ...prev };
      const motorsCopy = [...next.motors];
      motorsCopy[i] = { ...motorsCopy[i], [field]: value };
      next.motors = motorsCopy;
      return next;
    });
  };
  const applyManualData = () => {
    setMotors(prev => prev.map((m, i) => ({
      ...m,
      velocity: Number(manualData.motors[i]?.velocity) || 0,
      temperature: Number(manualData.motors[i]?.temperature) || 0,
    })));
    const id = parseInt(manualData.palletId, 10);
    const scoreNum = Number(manualData.score);
    const problems = manualData.problemsText.split(',').map(s => s.trim()).filter(Boolean);
    if (!Number.isNaN(id) && !Number.isNaN(scoreNum)) {
      setPallets(prev => {
        const idx = prev.findIndex(p => p.id === id);
        const newPallet = { id, score: scoreNum, problems, timestamp: new Date() };
        if (idx >= 0) { const copy = [...prev]; copy[idx] = { ...copy[idx], ...newPallet }; return copy; }
        return [...prev, newPallet];
      });
      setSelectedPallet(id);
    }
    setShowDataConfig(false);
    addNotification('✅ Dados manuais aplicados');
  };

  // helpers
  const getClassification = (score) => (score < 20 ? 'Péssimo' : score < 40 ? 'Ruim' : score < 70 ? 'Bom' : 'Ótimo');
  const getClassificationColor = (score) => (score < 20 ? '#ef4444' : score < 40 ? '#f97316' : score < 70 ? '#eab308' : '#22c55e');
  const getClassificationClass = (score) => (score < 20 ? 'text-red-500' : score < 40 ? 'text-orange-500' : score < 70 ? 'text-yellow-500' : 'text-green-600');
  const hasMotorProblem = (motor) => {
    const t = Number(motor?.temperature ?? 0);
    const vel = Number(motor?.velocity ?? 0);
    return t > 85 || t < 30 || vel > 180 || vel < 50;
  };

  // loading UI
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ backgroundColor: '#4600e8' }}>
        <div className="text-center">
          <h1 className="text-8xl font-bold text-white mb-4 font-display" style={{ fontFamily: 'Kdam Thmor Pro, sans-serif' }}>JASS</h1>
          <p className="text-white/90 text-2xl mb-12 font-display" style={{ fontFamily: 'Kdam Thmor Pro, sans-serif' }}>Just a Sorting System</p>
          <div className="w-96 h-3 bg-white/20 rounded-full overflow-hidden mx-auto">
            <div className="h-full bg-white rounded-full transition-all duration-500" style={{ width: `${loadingProgress}%` }} />
          </div>
          <p className="text-white/70 mt-4 text-sm">Carregando... {loadingProgress}%</p>
        </div>
      </div>
    );
  }

  // ------- componentes pequenos -------
  const SmallGauge = ({ value = 0, max, label, unit, type }) => {
    const v = Number.isFinite(value) ? value : 0;
    const percentage = (v / max) * 100;
    const rotation = (percentage * 180) / 100 - 90;
    const getColor = () => (type === 'temperature' ? (v < 60 ? '#10b981' : v < 80 ? '#f59e0b' : '#ef4444') : '#3b82f6');
    return (
      <div className="flex flex-col items-center p-2">
        <div className="text-xs font-medium text-gray-600">{label}</div>
        <div className="relative w-20 h-10">
          <svg className="w-full h-full" viewBox="0 0 100 60">
            <path d="M 10 50 A 40 40 0 0 1 90 50" fill="none" stroke="#e5e7eb" strokeWidth="6" strokeLinecap="round" />
            <path d="M 10 50 A 40 40 0 0 1 90 50" fill="none" stroke={getColor()} strokeWidth="6" strokeLinecap="round" strokeDasharray={`${percentage * 1.26} 126`} />
            <line x1="50" y1="50" x2="50" y2="25" stroke="#374151" strokeWidth="2" strokeLinecap="round" transform={`rotate(${rotation} 50 50)`} />
            <circle cx="50" cy="50" r="2" fill="#374151" />
          </svg>
        </div>
        <div className="mt-2 text-center">
          <span className="text-sm font-bold text-gray-800">{Math.round(v)}{unit}</span>
        </div>
        <div className="flex justify-between w-full text-xs text-gray-400 mt-1"><span>0</span><span>{max}</span></div>
      </div>
    );
  };

  // Visão Canvas (com grade + Q labels)
  const VisionCanvas = ({ insideModal = false }) => {
    const label = (txt, pos: 'tl'|'tr'|'bl'|'br') => {
      const base = "absolute text-[11px] px-2 py-0.5 rounded-md bg-black/50 text-white font-mono";
      const map = { tl: "top-2 left-2", tr: "top-2 right-2", bl: "bottom-2 left-2", br: "bottom-2 right-2" };
      return <div className={`${base} ${map[pos]}`}>{txt}</div>;
    };
    const q1 = vision.loads.q1; const q2 = vision.loads.q2; const q3 = vision.loads.q3; const q4 = vision.loads.q4;
    return (
      <div className={`relative rounded-xl overflow-hidden ${insideModal ? 'h-[70vh] w-full' : 'h-[360px] w-full'}`}>
        {/* frame (se vier) */}
        {vision.frameUrl ? (
          <img src={vision.frameUrl} alt="Visão computacional" className="w-full h-full object-cover" />
        ) : (
          <div className="w-full h-full" style={{ backgroundColor: '#0f1824' }} />
        )}

        {/* grade */}
        <div className="pointer-events-none absolute inset-0">
          <div className="absolute top-1/2 left-0 w-full h-[1px]" style={{ background: 'rgba(255,255,255,0.08)' }} />
          <div className="absolute left-1/2 top-0 h-full w-[1px]" style={{ background: 'rgba(255,255,255,0.08)' }} />
        </div>

        {/* labels Q */}
        {label(`Q1: ${q1 ?? '--'}`, 'tl')}
        {label(`Q2: ${q2 ?? '--'}`, 'tr')}
        {label(`Q3: ${q3 ?? '--'}`, 'bl')}
        {label(`Q4: ${q4 ?? '--'}`, 'br')}

        {!vision.frameUrl && (
          <div className="absolute inset-0 flex items-center justify-center">
            <span className="text-sm text-white/80">Sem visão no momento...</span>
          </div>
        )}
      </div>
    );
  };

  // ---- DASHBOARDS (já existentes) ----
  const DashboardChart = () => {
    const chartData = [
      { label: 'Péssimo', count: pallets.filter(p => p.score < 20).length, color: '#ef4444' },
      { label: 'Ruim',    count: pallets.filter(p => p.score >= 20 && p.score < 40).length, color: '#f97316' },
      { label: 'Bom',     count: pallets.filter(p => p.score >= 40 && p.score < 70).length, color: '#eab308' },
      { label: 'Ótimo',   count: pallets.filter(p => p.score >= 70).length, color: '#22c55e' }
    ];
    const maxCount = Math.max(1, ...chartData.map(d => d.count));
    return (
      <div className="bg-white rounded-lg shadow-lg p-6">
        <h2 className="text-xl font-semibold mb-4 font-display">Organização Geral dos últimos Pallets</h2>
        <div className="h-64 flex items-end justify-around">
          {chartData.map((item, index) => (
            <div key={index} className="flex flex-col items-center flex-1">
              <div className="text-sm font-medium mb-2">{item.count}</div>
              <div className="w-full max-w-24 rounded-t transition-all duration-500" style={{ height: `${(item.count / (maxCount || 1)) * 200}px`, backgroundColor: item.color, minHeight: '20px' }} />
              <div className="text-sm mt-2 font-medium">{item.label}</div>
            </div>
          ))}
        </div>
        <div className="flex justify-between text-xs text-gray-500 mt-4"><span>0</span><span className="text-center">Quantidade de Pallets</span><span>{maxCount * 2}</span></div>
      </div>
    );
  };

  const LineChart = () => {
    const labels: string[] = (() => {
      if (historicalData.ticks) {
        return historicalData.ticks.map((d: Date) =>
          d.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
        );
      }
      return historicalData.timestamps || [];
    })();
    const series = { pessimo: historicalData.pessimo || [], ruim: historicalData.ruim || [], bom: historicalData.bom || [], otimo: historicalData.otimo || [] };
    const points = Math.max(labels.length, series.pessimo.length, series.ruim.length, series.bom.length, series.otimo.length, 2);
    const { ref: containerRef, width: containerWidth } = useMeasureWidth();
    const svgHeight = 420; const padding = { top: 56, right: 80, bottom: 64, left: 64 };
    const STEP_X = 100;
    const innerWidthNeeded = Math.max(0, (points - 1) * STEP_X);
    const innerWidthVisible = Math.max(640, containerWidth - padding.left - padding.right);
    const innerWidth = Math.max(innerWidthVisible, innerWidthNeeded);
    const innerHeight = svgHeight - (padding.top + padding.bottom);
    const svgWidth = padding.left + innerWidth + padding.right;
    const maxValue = Math.max(6, ...series.pessimo, ...series.ruim, ...series.bom, ...series.otimo);
    const R = 4, S = 2;
    const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
    const xMin = padding.left + R + S, xMax = padding.left + innerWidth - (R + S);
    const yMin = padding.top + R + S, yMax = padding.top + innerHeight - (R + S);
    const getX = (i: number) => { if (points <= 1) return clamp(padding.left, xMin, xMax); const raw = padding.left + (i / (points - 1)) * innerWidth; return clamp(raw, xMin, xMax); };
    const getY = (v: number) => { const frac = (v / maxValue); const raw = padding.top + (innerHeight - frac * innerHeight); return clamp(raw, yMin, yMax); };
    const createPath = (data: number[]) => data.map((v, i) => `${i === 0 ? 'M' : 'L'} ${getX(i)} ${getY(v)}`).join(' ');
    const labelStride = Math.max(1, Math.ceil(points / 10));
    return (
      <div className="bg-white rounded-lg shadow-lg p-6 mt-4">
        <h2 className="text-xl font-semibold mb-4 font-display">Evolução Temporal dos Pallets - Tempo Real</h2>
        <p className="text-sm text-gray-600 mb-4">Monitoramento contínuo da qualidade dos pallets após processamento pelo Hexapod</p>
        <div ref={containerRef} className="relative overflow-x-auto">
          <svg width={svgWidth} height={svgHeight}>
            <defs><clipPath id="plotArea"><rect x={padding.left} y={padding.top} width={innerWidth} height={innerHeight} rx="4" ry="4" /></clipPath></defs>
            {Array.from({ length: 7 }).map((_, i) => (
              <g key={`gh-${i}`}><line x1={padding.left} y1={getY(i)} x2={padding.left + innerWidth} y2={getY(i)} stroke="#e5e7eb" strokeWidth="1" />
                <text x={padding.left - 10} y={getY(i) + 4} textAnchor="end" className="text-xs fill-gray-500">{i}</text></g>
            ))}
            {Array.from({ length: points }).map((_, i) => (
              <g key={`gv-${i}`}><line x1={getX(i)} y1={padding.top} x2={getX(i)} y2={padding.top + innerHeight} stroke="#f1f5f9" strokeWidth="1" />
                {i % labelStride === 0 && (<text x={getX(i)} y={padding.top + innerHeight + 20} textAnchor="middle" className="text-[10px] fill-gray-600">{labels[i] ?? ''}</text>)}</g>
            ))}
            <rect x={padding.left} y={padding.top} width={innerWidth} height={innerHeight} fill="none" stroke="#e2e8f0" strokeWidth="1" rx="6" ry="6" />
            <g clipPath="url(#plotArea)">
              {(['pessimo','#ef4444'],['ruim','#f97316'],['bom','#eab308'],['otimo','#22c55e']).map ? null : null}
              <g><path d={createPath(series.pessimo)} fill="none" stroke="#ef4444" strokeWidth={S} strokeLinecap="round" />
                {series.pessimo.map((v, i) => (<circle key={`p-${i}`} cx={getX(i)} cy={getY(v)} r={R} fill="white" stroke="#ef4444" strokeWidth={S} />))}</g>
              <g><path d={createPath(series.ruim)} fill="none" stroke="#f97316" strokeWidth={S} strokeLinecap="round" />
                {series.ruim.map((v, i) => (<circle key={`r-${i}`} cx={getX(i)} cy={getY(v)} r={R} fill="white" stroke="#f97316" strokeWidth={S} />))}</g>
              <g><path d={createPath(series.bom)} fill="none" stroke="#eab308" strokeWidth={S} strokeLinecap="round" />
                {series.bom.map((v, i) => (<circle key={`b-${i}`} cx={getX(i)} cy={getY(v)} r={R} fill="white" stroke="#eab308" strokeWidth={S} />))}</g>
              <g><path d={createPath(series.otimo)} fill="none" stroke="#22c55e" strokeWidth={S} strokeLinecap="round" />
                {series.otimo.map((v, i) => (<circle key={`o-${i}`} cx={getX(i)} cy={getY(v)} r={R} fill="white" stroke="#22c55e" strokeWidth={S} />))}</g>
            </g>
          </svg>
        </div>
        <div className="flex items-center justify-center gap-6 mt-4">
          <div className="flex items-center gap-2"><div className="w-4 h-0.5 bg-red-500" /><span className="text-sm text-gray-600">Péssimo</span></div>
          <div className="flex items-center gap-2"><div className="w-4 h-0.5 bg-orange-500" /><span className="text-sm text-gray-600">Ruim</span></div>
          <div className="flex items-center gap-2"><div className="w-4 h-0.5 bg-yellow-500" /><span className="text-sm text-gray-600">Bom</span></div>
          <div className="flex items-center gap-2"><div className="w-4 h-0.5 bg-green-500" /><span className="text-sm text-gray-600">Ótimo</span></div>
        </div>
        <div className="flex justify-between text-xs text-gray-500 mt-2"><span>Quantidade de Pallets Processados</span><span>Tempo (intervalos de 30 minutos)</span></div>
      </div>
    );
  };

  // ------------- UI -------------
  return (
    <>
      <style>{`
        @keyframes fastBlink { 0%, 50% { opacity: 1; } 25%, 75% { opacity: 0; } }
        .segbtn { border:1px solid #E5E7EB; background:#fff; color:#111827; }
        .segbtn.active { border-color:#612ccd; color:#612ccd; box-shadow:0 0 0 2px rgba(97,44,205,0.12) inset; }
      `}</style>

      <div className="min-h-screen bg-gray-50">
        {/* Header */}
        <div className="bg-white shadow-sm border-b">
          <div className="px-4 py-3">
            <div className="flex items-center justify-between">
              <h1 className="text-2xl font-extrabold font-display" style={{ color: '#4600e8', fontFamily: 'Kdam Thmor Pro, sans-serif' }}>JASS</h1>
              <div className="flex items-center gap-4">
                <button onClick={() => setShowDataConfig(true)} className="p-2 rounded hover:bg-gray-100 transition-colors"><Database className="w-5 h-5 text-gray-600" /></button>
                <div className="relative">
                  <button ref={notifButtonRef} onClick={() => setShowNotifications((v) => !v)} className="p-2 rounded hover:bg-gray-100 transition-colors relative">
                    <Bell className="w-5 h-5 text-gray-600" />
                    {unreadNotifications > 0 && (
                      <span className="absolute -top-1 -right-1 text-white text-xs rounded-full w-5 h-5 flex items-center justify-center" style={{ backgroundColor: '#4600e8' }}>{unreadNotifications}</span>
                    )}
                  </button>
                  {showNotifications && (
                    <div ref={notifPanelRef} className="absolute right-0 top-12 w-80 bg-white shadow-xl rounded-lg border z-50" style={{ height: '400px' }}>
                      <div className="h-full flex flex-col">
                        <div className="p-4 border-b bg-gray-50 flex-shrink-0">
                          <h3 className="font-semibold">Notificações do Sistema</h3>
                          <p className="text-xs text-gray-600 mt-1">Alertas do JASS e linha de produção</p>
                        </div>
                        <div className="flex-1 overflow-y-auto min-h-0">
                          {notifications.length === 0 ? (
                            <div className="p-4 text-center text-gray-500 text-sm">Nenhuma notificação</div>
                          ) : notifications.map((notif) => (
                            <div key={notif.id} onClick={() => handleNotificationClick(notif)} className={`p-3 border-b hover:bg-gray-50 cursor-pointer transition-colors ${!notif.read ? 'bg-purple-50' : ''}`}>
                              <div className="flex items-start gap-2">
                                <div className={`w-2 h-2 rounded-full mt-1.5 flex-shrink-0 ${!notif.read ? 'animate-pulse' : 'bg-gray-400'}`} style={{ backgroundColor: !notif.read ? '#4600e8' : undefined }} />
                                <div className="flex-1 min-w-0">
                                  <p className={`text-sm break-words ${!notif.read ? 'font-medium' : 'text-gray-600'}`} style={{ color: !notif.read ? '#4600e8' : undefined }}>{notif.text}</p>
                                  <p className="text-xs text-gray-400 mt-1">{new Date(notif.time).toLocaleTimeString('pt-BR')}</p>
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                        <div className="p-2 bg-gray-50 border-t flex-shrink-0">
                          <button onClick={(e) => { e.stopPropagation(); clearAllNotifications(); }} className="text-xs text-gray-500 hover:text-gray-700 w-full text-center">Limpar todas as notificações</button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Navigation */}
          <div className="px-4 pb-2">
            <div className="flex gap-6">
              <button onClick={() => setActiveTab('dashboard')} className={`pb-2 text-sm font-medium border-b-2 transition-colors ${activeTab === 'dashboard' ? 'border-current' : 'text-gray-600 border-transparent hover:text-gray-800'}`} style={{ color: activeTab === 'dashboard' ? '#4600e8' : undefined }}>Dashboard</button>
              <button onClick={() => setActiveTab('analise')}   className={`pb-2 text-sm font-medium border-b-2 transition-colors ${activeTab === 'analise'   ? 'border-current' : 'text-gray-600 border-transparent hover:text-gray-800'}`} style={{ color: activeTab === 'analise'   ? '#4600e8' : undefined }}>Análise de pallet</button>
              <button onClick={() => setActiveTab('sistema')}   className={`pb-2 text-sm font-medium border-b-2 transition-colors ${activeTab === 'sistema'   ? 'border-current' : 'text-gray-600 border-transparent hover:text-gray-800'}`} style={{ color: activeTab === 'sistema'   ? '#4600e8' : undefined }}>Sistema</button>
            </div>
          </div>
        </div>

        {/* Content */}
        <div className="p-4">
          {activeTab === 'dashboard' && (
            <div className="max-w-6xl mx-auto">
              <DashboardChart />
              <LineChart />
            </div>
          )}

          {activeTab === 'analise' && (
            <div className="flex gap-4 h-[calc(100vh-120px)]">
              {/* Índice de Pallets */}
              <div className="w-80 bg-white rounded-lg shadow-sm p-4 flex flex-col" style={{ height: 'calc(100vh - 140px)' }}>
                <h3 className="font-semibold mb-3 flex-shrink-0 font-display">Índice de Pallets</h3>
                <div className="mb-3 space-y-2 flex-shrink-0">
                  <div className="flex gap-2">
                    <input type="text" placeholder="Pesquisar pallet..." value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} className="flex-1 px-3 py-2 border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-purple-500" />
                    <button onClick={() => setShowFilters(!showFilters)} className={`p-2 rounded-lg border transition-colors ${showFilters ? 'bg-gray-100' : 'hover:bg-gray-50'}`}>
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 4a1 1 0 011-1h16a1 1 0 011 1v2.586a1 1 0 01-.293.707l-6.414 6.414a1 1 0 00-.293.707V17l-4 4v-6.586a1 1 0 00-.293-.707L3.293 7.293A1 1 0 013 6.586V4z" /></svg>
                    </button>
                  </div>
                  {showFilters && (
                    <div className="p-3 border rounded-lg bg-gray-50 space-y-3 flex-shrink-0">
                      <div>
                        <p className="text-xs font-medium mb-2">Tipo de pesquisa:</p>
                        <div className="space-y-1">
                          {['all','number','datetime'].map(v => (
                            <label key={v} className="flex items-center text-xs">
                              <input type="radio" name="searchType" value={v} checked={searchType === v} onChange={(e) => setSearchType(e.target.value)} className="mr-2" />
                              {v === 'all' ? 'Todos' : v === 'number' ? 'Número do pallet' : 'Data e hora'}
                            </label>
                          ))}
                        </div>
                      </div>
                      <div>
                        <p className="text-xs font-medium mb-2">Qualidade:</p>
                        <div className="space-y-1">
                          {['Péssimo', 'Ruim', 'Bom', 'Ótimo'].map(quality => (
                            <label key={quality} className="flex items-center text-xs">
                              <input type="checkbox" checked={qualityFilter.indexOf(quality) !== -1}
                                onChange={(e) => { if (e.target.checked) setQualityFilter([...qualityFilter, quality]); else setQualityFilter(qualityFilter.filter(q => q !== quality)); }} className="mr-2" />
                              {quality}
                            </label>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                <div className="flex-1 overflow-y-auto min-h-0" style={{ maxHeight: 'calc(100% - 120px)' }}>
                  <div className="space-y-2 pr-2">
                    {[...pallets]
                      .sort((a, b) => b.id - a.id)
                      .filter(pallet => {
                        if (searchTerm) {
                          const palletIdStr = String(pallet.id);
                          const dateStr = new Date(pallet.timestamp).toLocaleString('pt-BR');
                          if (searchType === 'number') return palletIdStr.indexOf(searchTerm) !== -1;
                          if (searchType === 'datetime') return dateStr.indexOf(searchTerm) !== -1;
                          return palletIdStr.indexOf(searchTerm) !== -1 || dateStr.indexOf(searchTerm) !== -1;
                        }
                        if (qualityFilter.length > 0) {
                          const classification = getClassification(pallet.score);
                          return qualityFilter.indexOf(classification) !== -1;
                        }
                        return true;
                      })
                      .map(pallet => (
                        <button key={pallet.id} onClick={() => setSelectedPallet(pallet.id)}
                          className={`w-full text-left p-3 rounded-lg transition-colors ${selectedPallet === pallet.id ? 'bg-purple-100' : 'hover:bg-gray-50'}`}
                          style={{ backgroundColor: selectedPallet === pallet.id ? '#4600e820' : undefined }}>
                          <div className="flex items-center justify-between">
                            <div className="flex-1">
                              <span className={`font-medium ${getClassificationClass(pallet.score)}`}>Pallet {pallet.id}</span>
                              <div className="text-xs text-gray-500 mt-1">
                                {(pallet.problems?.length ?? 0)} problema{(pallet.problems?.length ?? 0) !== 1 ? 's' : ''}
                              </div>
                              <div className="text-xs text-gray-400 mt-1">{new Date(pallet.timestamp).toLocaleString('pt-BR')}</div>
                            </div>
                            <div className="flex items-center gap-2">
                              <span className="text-sm font-bold">{pallet.score}</span>
                              <div className="w-2 h-2 rounded-full" style={{ backgroundColor: getClassificationColor(pallet.score) }} />
                            </div>
                          </div>
                        </button>
                      ))}
                  </div>
                </div>
              </div>

              {/* Detalhes do Pallet */}
              <div className="flex-1 bg-white rounded-lg shadow-sm p-6 h-full overflow-hidden flex flex-col">
                <div className="flex items-center justify-between mb-6 flex-shrink-0">
                  <button onClick={() => setSelectedPallet(prev => {
                    const ordered = [...pallets].sort((a,b)=>a.id-b.id);
                    const idx = ordered.findIndex(p => p.id === prev);
                    return idx > 0 ? ordered[idx-1].id : (ordered[0]?.id ?? prev);
                  })} className="p-2 rounded hover:bg-gray-100 flex items-center gap-1">
                    <ChevronLeft className="w-5 h-5" /><span className="text-sm">Anterior</span>
                  </button>

                  <h2 className="text-xl font-semibold font-display">Pallet {selectedPallet ?? '-'}</h2>

                  <button onClick={() => setSelectedPallet(prev => {
                    const ordered = [...pallets].sort((a,b)=>a.id-b.id);
                    const idx = ordered.findIndex(p => p.id === prev);
                    return idx >= 0 && idx < ordered.length - 1 ? ordered[idx+1].id : (ordered[ordered.length-1]?.id ?? prev);
                  })} className="p-2 rounded hover:bg-gray-100 flex items-center gap-1">
                    <span className="text-sm">Próximo</span><ChevronRight className="w-5 h-5" />
                  </button>
                </div>

                <div className="flex items-center gap-3 mb-4">
                  <button className={`segbtn px-4 py-2 rounded-xl ${activeMediaTab === 'model3d' ? 'active' : ''}`} onClick={() => setActiveMediaTab('model3d')}>Modelo 3D</button>
                  <button className={`segbtn px-4 py-2 rounded-xl ${activeMediaTab === 'vision' ? 'active' : ''}`} onClick={() => setActiveMediaTab('vision')}>Visão computacional e IA</button>

                  {/* botão expandir conforme aba */}
                  {activeMediaTab === 'model3d' && (
                    <button onClick={() => setShowExpanded3D(true)} className="ml-auto segbtn px-3 py-2 rounded-xl hover:bg-gray-50 flex items-center gap-2">
                      <Maximize2 className="w-4 h-4" /> <span className="text-sm">Expandir</span>
                    </button>
                  )}
                  {activeMediaTab === 'vision' && (
                    <button onClick={() => setShowVisionExpanded(true)} className="ml-auto segbtn px-3 py-2 rounded-xl hover:bg-gray-50 flex items-center gap-2">
                      <Maximize2 className="w-4 h-4" /> <span className="text-sm">Expandir</span>
                    </button>
                  )}
                </div>

                <div className="flex-1 overflow-y-auto">
                  <div className="grid grid-cols-2 gap-6">
                    <div>
                      {/* Área de mídia */}
                      {activeMediaTab === 'model3d' ? (
                        <Pallet3DModel
                          score={pallets.find(p => p.id === selectedPallet)?.score ?? 0}
                          expanded={false}
                          title={`Pallet ${selectedPallet ?? ''}`}
                        />
                      ) : (
                        <>
                          <VisionCanvas />
                          {/* Cards da visão (só nesta aba) */}
                          <div className="grid grid-cols-3 gap-3 mt-3">
                            <div className="border rounded-lg p-3">
                              <div className="text-xs text-gray-500">Cargas (Q1..Q4)</div>
                              <div className="mt-2 font-mono text-sm">
                                {`Q1: ${vision.loads.q1 ?? '--'}  |  Q2: ${vision.loads.q2 ?? '--'}`}<br/>
                                {`Q3: ${vision.loads.q3 ?? '--'}  |  Q4: ${vision.loads.q4 ?? '--'}`}
                              </div>
                            </div>
                            <div className="border rounded-lg p-3">
                              <div className="text-xs text-gray-500">Plataforma (°)</div>
                              <div className="mt-2 font-mono text-sm">
                                {`X: ${vision.platform.x ?? '--'}  |  Y: ${vision.platform.y ?? '--'}`}
                              </div>
                            </div>
                            <div className="border rounded-lg p-3">
                              <div className="text-xs text-gray-500">Vibração</div>
                              <div className="mt-2 font-mono text-sm">{`${vision.vibrationPercent ?? '--'}%`}</div>
                            </div>
                          </div>
                        </>
                      )}
                    </div>

                    <div>
                      <div className="flex items-center gap-2 mb-4">
                        <AlertTriangle className="w-5 h-5 text-red-500" />
                        <h3 className="font-medium font-display">Problemas</h3>
                      </div>
                      <div className="space-y-2">
                        {(pallets.find(p => p.id === selectedPallet)?.problems ?? []).length > 0
                          ? (pallets.find(p => p.id === selectedPallet)?.problems ?? []).map((problem, index) => (
                              <div key={index} className="flex items-start gap-2">
                                <div className="w-1.5 h-1.5 rounded-full bg-red-500 mt-1.5"></div>
                                <p className="text-sm text-gray-700">{problem}</p>
                              </div>
                            ))
                          : <p className="text-sm text-green-600">Nenhum problema detectado</p>}
                      </div>
                    </div>
                  </div>

                  {/* KPIs fixos */}
                  <div className="mt-6 pt-6 border-t">
                    <div className="grid grid-cols-3 gap-4 text-center">
                      <div>
                        <p className="text-sm text-gray-500">Problemas:</p>
                        <p className="text-lg font-semibold">{(pallets.find(p => p.id === selectedPallet)?.problems?.length) || 0}</p>
                      </div>
                      <div>
                        <p className="text-sm text-gray-500">Nota de qualidade de organização:</p>
                        <p className={`text-lg font-bold ${getClassificationClass(pallets.find(p => p.id === selectedPallet)?.score || 0)}`}>
                          {(pallets.find(p => p.id === selectedPallet)?.score) ?? 0} = {getClassification(pallets.find(p => p.id === selectedPallet)?.score || 0)}
                        </p>
                      </div>
                      <div>
                        <p className="text-sm text-gray-500">Quantidade de pacotes no pallet:</p>
                        <p className="text-lg font-semibold">6</p>
                      </div>
                    </div>
                    <div className="mt-4 text-center">
                      <p className="text-sm text-gray-500">Quantidade de sacos em cada pacote:</p>
                      <p className="text-lg font-semibold">8</p>
                    </div>
                    <div className="mt-4 text-center border-t pt-4">
                      <p className="text-sm text-gray-500">Data e hora de passagem pela esteira:</p>
                      <p className="text-lg font-semibold">
                        {selectedPallet ? new Date(pallets.find(p => p.id === selectedPallet)?.timestamp ?? new Date()).toLocaleString('pt-BR') : '-'}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'sistema' && (
            <div className="max-w-7xl mx-auto">
              <h2 className="text-xl font-semibold text-center mb-2 font-display">Monitoramento do JASS - Plataforma Stewart</h2>
              <p className="text-sm text-gray-600 text-center mb-4">Sistema de uniformização de densidade dos sacos de sabão em pó</p>
              <div className="grid grid-cols-3 gap-3">
                {motors.map(motor => (
                  <div key={motor.id} className="bg-white rounded-lg shadow-sm border p-3">
                    <div className="flex items-center justify-center gap-2 mb-2">
                      <div className={`w-3 h-3 rounded-full ${hasMotorProblem(motor) ? 'bg-red-500' : 'bg-gray-600'}`} style={{ animation: hasMotorProblem(motor) ? 'fastBlink 0.3s infinite' : 'none' }} />
                      <h3 className="text-sm font-semibold text-center">Motor {motor.id}</h3>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <SmallGauge value={motor.velocity} max={200} label="Velocidade" unit=" RPM" type="velocity" />
                      <SmallGauge value={motor.temperature} max={100} label="Temperatura" unit="°C" type="temperature" />
                    </div>
                    <div className="flex items-center justify-center gap-4 mt-2 text-xs">
                      <div className="flex items-center gap-1"><div className="w-2 h-2 bg-blue-500 rounded-full"></div><span className="text-gray-600">Vel</span></div>
                      <div className="flex items-center gap-1"><div className="w-2 h-2 bg-green-500 rounded-full"></div><span className="text-gray-600">Temp</span></div>
                    </div>
                  </div>
                ))}
              </div>
              <div className="mt-4 bg-white rounded-lg shadow-sm border p-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2"><div className="w-2 h-2 bg-green-500 rounded-full animate-pulse"></div><span className="text-sm text-gray-700">JASS Operacional - Uniformizando Pallets</span></div>
                  <div className="text-xs text-gray-500">Última atualização: {new Date().toLocaleTimeString('pt-BR')}</div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Modal 3D */}
        {showExpanded3D && (
          <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-8">
            <div className="bg-white rounded-lg p-6 relative w-full h-full max-w-[90vw] max-h-[90vh]">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-semibold font-display">Modelo 3D</h3>
                <button onClick={() => setShowExpanded3D(false)} className="p-1 hover:bg-gray-100 rounded"><X className="w-5 h-5" /></button>
              </div>
              <div className="flex items-center justify-center h-[calc(100%-60px)]">
                <Pallet3DModel score={pallets.find(p => p.id === selectedPallet)?.score ?? 0} expanded={true} title={`Pallet ${selectedPallet ?? ''}`} />
              </div>
            </div>
          </div>
        )}

        {/* Modal Visão */}
        {showVisionExpanded && (
          <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-8">
            <div className="bg-white rounded-lg p-6 relative w-full h-full max-w-[95vw] max-h-[90vh]">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-semibold font-display">Visão computacional</h3>
                <button onClick={() => setShowVisionExpanded(false)} className="p-1 hover:bg-gray-100 rounded"><X className="w-5 h-5" /></button>
              </div>
              <VisionCanvas insideModal />
            </div>
          </div>
        )}

        {/* Modal Configurar Dados */}
        {showDataConfig && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
            <div className="bg-white rounded-lg p-6 w-full max-w-xl max-h-[85vh] overflow-y-auto">
              <div className="flex items-center justify-between mb-6">
                <h3 className="text-lg font-semibold font-display">Configurar Dados</h3>
                <button onClick={() => setShowDataConfig(false)} className="p-1 hover:bg-gray-100 rounded"><X className="w-5 h-5" /></button>
              </div>

              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium mb-2">Fonte de Dados</label>
                  <div className="space-y-2">
                    <label className="flex items-center">
                      <input type="radio" name="dataSource" value="api" checked={dataSource === 'api'} onChange={(e) => setDataSource(e.target.value)} className="mr-2" />
                      <span>API/Tempo Real</span>
                    </label>
                    <label className="flex items-center">
                      <input type="radio" name="dataSource" value="manual" checked={dataSource === 'manual'} onChange={(e) => { setDataSource(e.target.value); prefillManualFromCurrent(); }} className="mr-2" />
                      <span>Dados Manuais</span>
                    </label>
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium mb-2">Endpoint Python</label>
                  <input type="text" value={apiEndpoint} onChange={(e) => setApiEndpoint(e.target.value)} className="w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500" placeholder="http://localhost:8000/api/data" />
                </div>

                <div>
                  <label className="block text-sm font-medium mb-2">Intervalo de Atualização (ms)</label>
                  <input type="number" value={updateInterval} onChange={(e) => setUpdateInterval(Number(e.target.value))} className="w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500" placeholder="2000" />
                </div>

                <label className="flex items-center">
                  <input type="checkbox" checked={realTimeEnabled} onChange={(e) => setRealTimeEnabled(e.target.checked)} className="mr-2" disabled={dataSource === 'manual'} />
                  <span className={`text-sm ${dataSource === 'manual' ? 'text-gray-400' : ''}`}>Dados em tempo real</span>
                </label>

                {dataSource === 'manual' && (
                  <div className="mt-6 space-y-4">
                    <h4 className="text-base font-semibold border-t pt-4">Inserir Dados Manuais</h4>
                    <div>
                      <label className="block text-sm font-medium mb-1">ID do Pallet</label>
                      <input type="number" value={manualData.palletId} onChange={(e) => setManualData(s => ({ ...s, palletId: e.target.value }))} className="w-full px-3 py-2 border rounded-lg" placeholder="ex: 11" />
                    </div>
                    <div>
                      <label className="block text-sm font-medium mb-1">Nota (0-100)</label>
                      <input type="number" min={0} max={100} value={manualData.score} onChange={(e) => setManualData(s => ({ ...s, score: e.target.value }))} className="w-full px-3 py-2 border rounded-lg" placeholder="ex: 75" />
                    </div>
                    <div>
                      <label className="block text-sm font-medium mb-1">Problemas (separados por vírgula)</label>
                      <textarea rows={3} value={manualData.problemsText} onChange={(e) => setManualData(s => ({ ...s, problemsText: e.target.value }))} className="w-full px-3 py-2 border rounded-lg" placeholder="Irregularidade, Densidade irregular" />
                    </div>
                    <div className="space-y-4">
                      {Array.from({ length: 3 }).map((_, i) => (
                        <div key={i} className="border-t pt-4">
                          <p className="text-sm font-semibold mb-2">Motor {i + 1}</p>
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                            <div>
                              <label className="block text-xs font-medium mb-1">Velocidade (RPM)</label>
                              <input type="number" value={manualData.motors[i]?.velocity ?? ''} onChange={(e) => handleManualMotorChange(i, 'velocity', e.target.value)} className="w-full px-3 py-2 border rounded-lg" placeholder="ex: 150" />
                            </div>
                            <div>
                              <label className="block text-xs font-medium mb-1">Temperatura (°C)</label>
                              <input type="number" value={manualData.motors[i]?.temperature ?? ''} onChange={(e) => handleManualMotorChange(i, 'temperature', e.target.value)} className="w-full px-3 py-2 border rounded-lg" placeholder="ex: 70" />
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div className="flex gap-3 mt-6">
                <button onClick={() => setShowDataConfig(false)} className="flex-1 px-4 py-2 bg-gray-200 text-gray-800 rounded-lg hover:bg-gray-300 transition-colors">Cancelar</button>
                <button onClick={() => { if (dataSource === 'manual') { applyManualData(); } else { setShowDataConfig(false); addNotification('Configurações atualizadas'); fetchApiData(); } }} className="flex-1 px-4 py-2 text-white rounded-lg hover:opacity-90 transition-opacity" style={{ backgroundColor: '#4600e8' }}>
                  Salvar
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </>
  );
};

export default JASSSystem;
