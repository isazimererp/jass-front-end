// @ts-nocheck 
/* eslint-disable no-undef */
// Sistema JASS - Just a Sorting System
// Sistema de monitoramento de qualidade de pallets com visualização 3D

import React, { useState, useEffect, useRef } from 'react';
import { Bell, X, ChevronLeft, ChevronRight, AlertTriangle, Database } from 'lucide-react';
import Pallet3DModel from './Pallet3DModel';

// Mede a largura disponível do container (usa ResizeObserver)
const useMeasureWidth = () => {
  const ref = React.useRef<HTMLDivElement | null>(null);
  const [width, setWidth] = React.useState(960); // fallback inicial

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
  const [loading, setLoading] = useState(true);
  const [loadingProgress, setLoadingProgress] = useState(0);
  const [activeTab, setActiveTab] = useState('dashboard');
  const [selectedPallet, setSelectedPallet] = useState(1);
  const [showExpanded3D, setShowExpanded3D] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const [showDataConfig, setShowDataConfig] = useState(false);
  // Refs para click-fora das notificações
  const notifButtonRef = useRef<HTMLButtonElement | null>(null);
  const notifPanelRef  = useRef<HTMLDivElement  | null>(null);

  
  // Configurações de dados
  const [dataSource, setDataSource] = useState<'api' | 'manual'>('api');
  const [apiEndpoint, setApiEndpoint] = useState('http://localhost:8000/api/data');
  const [updateInterval, setUpdateInterval] = useState(2000);
  const [realTimeEnabled, setRealTimeEnabled] = useState(false);

  // Notificações
  const [notifications, setNotifications] = useState([
    { id: 1, text: 'Queda do Pallet 8', read: false, time: new Date() },
    { id: 2, text: 'Motor 3 com temperatura elevada', read: false, time: new Date() },
    { id: 3, text: 'Pallet 5 com problemas de alinhamento', read: true, time: new Date() },
    { id: 4, text: 'Sistema reiniciado com sucesso', read: true, time: new Date() },
    { id: 5, text: 'Hexapod calibrado com sucesso', read: false, time: new Date() },
    { id: 6, text: 'Manutenção programada em 2 horas', read: true, time: new Date() }
  ]);

  const [unreadNotifications, setUnreadNotifications] = useState(3);
  
 /**
 * Toca um som de notificação com timbre de sino ("tinnnnn").
 * - Usa um oscilador principal + uma parcial aguda e uma leve FM
 * - Ataque curtíssimo e decaimento suave (~1.2s)
 */
const playNotificationSound = (): void => {
  try {
    const AudioContextCtor =
      (window as any).AudioContext || (window as any).webkitAudioContext;
    if (!AudioContextCtor) return;

    const audioContext = new AudioContextCtor();

    // =================== Parâmetros ===================
    const BASE_FREQ = 1400;       // Hz (tom base do sino)
    const ATTACK = 0.006;         // s
    const DECAY = 0.2;            // s
    const PARTIAL_RATIO = 2.2;    // parcial aguda ~2.2x
    const FM_RATE = 0.5;          // Hz (velocidade da FM)
    const FM_DEPTH = 220;         // Hz (profundidade da FM)
    const MASTER_GAIN = 0.25;     // volume geral (0–1)
    // ==================================================

    const start = audioContext.currentTime;

    // Master + compressor (protege de picos)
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

    // Envelope (amplitude)
    const amp = audioContext.createGain();
    amp.gain.setValueAtTime(0.0001, start);
    amp.gain.exponentialRampToValueAtTime(1.0, start + ATTACK);
    amp.gain.exponentialRampToValueAtTime(0.0001, start + DECAY);
    amp.connect(compressor);

    // Oscilador principal (sino)
    const carrier = audioContext.createOscillator();
    carrier.type = 'sine';
    carrier.frequency.setValueAtTime(BASE_FREQ, start);
    // leve “queda” de pitch deixa mais natural
    carrier.frequency.exponentialRampToValueAtTime(
      BASE_FREQ * 0.72,
      start + DECAY
    );
    carrier.connect(amp);

    // Parcial aguda (brilho do sino)
    const partial = audioContext.createOscillator();
    partial.type = 'sine';
    partial.frequency.setValueAtTime(BASE_FREQ * PARTIAL_RATIO, start);
    partial.frequency.exponentialRampToValueAtTime(
      BASE_FREQ * 1.6,
      start + DECAY
    );
    const partialGain = audioContext.createGain();
    partialGain.gain.value = 0.35; // intensidade da parcial
    partial.connect(partialGain);
    partialGain.connect(amp);

    // FM leve para deixar metálico
    const mod = audioContext.createOscillator();
    mod.type = 'sine';
    mod.frequency.setValueAtTime(BASE_FREQ * FM_RATE, start);
    const modGain = audioContext.createGain();
    modGain.gain.value = FM_DEPTH;
    mod.connect(modGain);
    modGain.connect(carrier.frequency);

    // Iniciar / parar
    carrier.start(start);
    partial.start(start);
    mod.start(start);

    const stopAt = start + DECAY + 0.05;
    carrier.stop(stopAt);
    partial.stop(stopAt);
    mod.stop(stopAt);

    // Fecha o contexto após terminar (libera recursos)
    setTimeout(() => {
      audioContext.close().catch(() => {/* ignore */});
    }, (DECAY + 0.2) * 1000);
  } catch (error) {
    console.warn('Erro ao tocar o som de notificação:', error);
  }
};

  
  const markAsRead = (notifId) => {
    setNotifications(prev => prev.map(notif => 
      notif.id === notifId ? { ...notif, read: true } : notif
    ));
    setUnreadNotifications(prev => Math.max(0, prev - 1));
  };

  const clearAllNotifications = () => {
    setNotifications([]);
    setUnreadNotifications(0);
  };
  
  const handleNotificationClick = (notif) => {
    if (!notif.read) {
      markAsRead(notif.id);
    }
    if (notif.text.indexOf('Motor') !== -1 || notif.text.indexOf('Manutenção') !== -1 || notif.text.indexOf('Hexapod') !== -1) {
      setActiveTab('sistema');
    } else if (notif.text.indexOf('Pallet') !== -1 || notif.text.indexOf('pallet') !== -1) {
      const match = notif.text.match(/Pallet (\d+)/i);
      if (match) {
        const palletNum = parseInt(match[1]);
        setSelectedPallet(palletNum);
        setActiveTab('analise');
      }
    }
    setShowNotifications(false);
  };

  const addNotification = (text) => {
    const newNotif = {
      id: Date.now(),
      text,
      read: false,
      time: new Date()
    };
    setNotifications(prev => [newNotif, ...prev]);
    setUnreadNotifications(prev => prev + 1);
    playNotificationSound();
  };

  // Dados dos pallets
  const [pallets, setPallets] = useState([
    { id: 1, score: 20, problems: ['Densidade irregular dos sacos', 'Sacos desalinhados'], timestamp: new Date('2024-01-15 08:30:00') },
    { id: 2, score: 35, problems: ['Irregularidade na base', 'Risco médio de queda'], timestamp: new Date('2024-01-15 08:35:00') },
    { id: 3, score: 70, problems: ['Leve desalinhamento'], timestamp: new Date('2024-01-15 08:40:00') },
    { id: 4, score: 50, problems: ['Distribuição irregular', 'Necessita reorganização'], timestamp: new Date('2024-01-15 08:45:00') },
    { id: 5, score: 100, problems: [], timestamp: new Date('2024-01-15 08:50:00') },
    { id: 6, score: 80, problems: ['Pequena irregularidade'], timestamp: new Date('2024-01-15 08:55:00') },
    { id: 7, score: 15, problems: ['Alto risco de queda', 'Sacos mal empilhados', 'Requer intervenção'], timestamp: new Date('2024-01-15 09:00:00') },
    { id: 8, score: 45, problems: ['Densidade irregular', 'Alinhamento inadequado'], timestamp: new Date('2024-01-15 09:05:00') },
    { id: 9, score: 90, problems: ['Mínima irregularidade'], timestamp: new Date('2024-01-15 09:10:00') },
    { id: 10, score: 25, problems: ['Instabilidade crítica', 'Reorganização urgente', 'Risco de danos'], timestamp: new Date('2024-01-15 09:15:00') }
  ]);
  
  // Estados para pesquisa e filtros
  const [searchTerm, setSearchTerm] = useState('');
  const [searchType, setSearchType] = useState('all'); 
  const [qualityFilter, setQualityFilter] = useState([]);
  const [showFilters, setShowFilters] = useState(false);

  // Dados históricos para o gráfico de linhas
  const [historicalData, setHistoricalData] = useState({
    timestamps: ['00:00', '00:30', '01:00', '01:30', '02:00', '02:30', '03:00', '03:30', '04:00', '04:30'],
    pessimo: [1, 0, 1, 1, 0, 1, 1, 0, 1, 1],
    ruim: [2, 3, 2, 3, 3, 2, 3, 3, 2, 3],
    bom: [1, 2, 1, 2, 2, 3, 2, 1, 2, 2],
    otimo: [3, 3, 4, 3, 4, 3, 5, 4, 3, 4]
  });

  // Dados dos motores
  const [motors, setMotors] = useState([
    { id: 1, velocity: 159, temperature: 70 },
    { id: 2, velocity: 155, temperature: 64 },
    { id: 3, velocity: 192, temperature: 89 },
    { id: 4, velocity: 145, temperature: 72 },
    { id: 5, velocity: 168, temperature: 65 },
    { id: 6, velocity: 178, temperature: 75 }
  ]);

  // === NOVO: estado para dados manuais ===
  const [manualData, setManualData] = useState({
    palletId: '',
    score: '',
    problemsText: '',
    motors: Array.from({ length: 6 }, () => ({ velocity: '', temperature: '' })),
  });

  // Pré-preenche o formulário manual com os dados atuais
  const prefillManualFromCurrent = () => {
    setManualData({
      palletId: String(selectedPallet ?? ''),
      score: String(pallets[selectedPallet - 1]?.score ?? ''),
      problemsText: (pallets[selectedPallet - 1]?.problems ?? []).join(', '),
      motors: motors.map(m => ({
        velocity: String(Math.round(m.velocity)),
        temperature: String(Math.round(m.temperature)),
      })),
    });
  };

    // Fecha o popover de notificações ao clicar fora dele (ou fora do botão)
  // Fecha o popover de notificações ao clicar fora
  useEffect(() => {
    if (!showNotifications) return;

    const onWindowClick = (ev: MouseEvent) => {
      const target = ev.target as Node | null;
      const insidePanel = !!notifPanelRef.current?.contains(target as Node);
      const onButton    = !!notifButtonRef.current?.contains(target as Node);
      if (!insidePanel && !onButton) setShowNotifications(false);
    };

    window.addEventListener('click', onWindowClick); // sem capture
    return () => window.removeEventListener('click', onWindowClick);
  }, [showNotifications]);

  // Quando abrir o modal em modo "manual", pré-preencher
  useEffect(() => {
    if (showDataConfig && dataSource === 'manual') {
      prefillManualFromCurrent();
    }
  }, [showDataConfig, dataSource]);

  // Atualiza um campo de um motor do formulário
  const handleManualMotorChange = (i, field, value) => {
    setManualData(prev => {
      const next = { ...prev };
      const motorsCopy = [...next.motors];
      motorsCopy[i] = { ...motorsCopy[i], [field]: value };
      next.motors = motorsCopy;
      return next;
    });
  };

  // Aplica manualmente os dados no estado do app
  const applyManualData = () => {
    // 1) Atualiza motores
    setMotors(prev =>
      prev.map((m, i) => ({
        ...m,
        velocity: Number(manualData.motors[i]?.velocity) || 0,
        temperature: Number(manualData.motors[i]?.temperature) || 0,
      }))
    );

    // 2) Atualiza/cria o pallet informado
    const id = parseInt(manualData.palletId, 10);
    const scoreNum = Number(manualData.score);
    const problems = manualData.problemsText
      .split(',')
      .map(s => s.trim())
      .filter(Boolean);

    if (!Number.isNaN(id) && !Number.isNaN(scoreNum)) {
      setPallets(prev => {
        const idx = prev.findIndex(p => p.id === id);
        const newPallet = {
          id,
          score: scoreNum,
          problems,
          timestamp: new Date(),
        };
        if (idx >= 0) {
          const copy = [...prev];
          copy[idx] = { ...copy[idx], ...newPallet };
          return copy;
        }
        return [...prev, newPallet];
      });
      setSelectedPallet(id);
    }

    setShowDataConfig(false);
    addNotification('✅ Dados manuais aplicados');
  };

  // Simulação de carregamento inicial
  useEffect(() => {
    if (loading) {
      const interval = setInterval(() => {
        setLoadingProgress(prev => {
          if (prev >= 100) {
            setLoading(false);
            return 100;
          }
          return prev + 20;
        });
      }, 1000);
      return () => clearInterval(interval);
    }
  }, [loading]);

  // Atualização dos motores — agora respeita dataSource/realTime/intervalo
  useEffect(() => {
    if (dataSource === 'manual' || !realTimeEnabled) return;
    const interval = setInterval(() => {
      setMotors(prevMotors => 
        prevMotors.map(motor => ({
          ...motor,
          velocity: Math.max(0, Math.min(200, motor.velocity + (Math.random() - 0.5) * 10)),
          temperature: Math.max(20, Math.min(100, motor.temperature + (Math.random() - 0.5) * 5))
        }))
      );
    }, updateInterval);
    return () => clearInterval(interval);
  }, [dataSource, realTimeEnabled, updateInterval]);

  // Simulação de novos pallets na esteira
  useEffect(() => {
    const interval = setInterval(() => {
      setPallets(currentPallets => {
        const newPalletScore = Math.floor(Math.random() * 100);
        const problems = [];
        
        if (newPalletScore < 30) {
          problems.push('Sacos com densidade irregular', 'Alto risco de queda');
        } else if (newPalletScore < 60) {
          problems.push('Necessita ajuste do hexapod', 'Leve desalinhamento');
        } else if (newPalletScore < 80) {
          problems.push('Pequena irregularidade detectada');
        }

        const newPallet = {
          id: currentPallets.length + 1,
          score: newPalletScore,
          problems: problems,
          timestamp: new Date()
        };

        if (newPalletScore < 30) {
          addNotification(`⚠️ Pallet ${newPallet.id} com qualidade crítica: ${newPalletScore}`);
        }

        setHistoricalData(prev => {
          const newTimestamp = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
          const updatedTimestamps = [...prev.timestamps.slice(1), newTimestamp];
          
          const classification = newPalletScore < 20 ? 'pessimo' :
                                 newPalletScore < 40 ? 'ruim' :
                                 newPalletScore < 70 ? 'bom' : 'otimo';
          
          return {
            timestamps: updatedTimestamps,
            pessimo: [...prev.pessimo.slice(1), classification === 'pessimo' ? prev.pessimo[prev.pessimo.length - 1] + 1 : prev.pessimo[prev.pessimo.length - 1]],
            ruim:   [...prev.ruim.slice(1),   classification === 'ruim'   ? prev.ruim[prev.ruim.length - 1] + 1   : prev.ruim[prev.ruim.length - 1]],
            bom:    [...prev.bom.slice(1),    classification === 'bom'    ? prev.bom[prev.bom.length - 1] + 1    : prev.bom[prev.bom.length - 1]],
            otimo:  [...prev.otimo.slice(1),  classification === 'otimo'  ? prev.otimo[prev.otimo.length - 1] + 1  : prev.otimo[prev.otimo.length - 1]]
          };
        });

        return [...currentPallets, newPallet];
      });
    }, 30000);

    return () => clearInterval(interval);
  }, []);

  const getClassification = (score) => {
    if (score < 20) return 'Péssimo';
    if (score < 40) return 'Ruim';
    if (score < 70) return 'Bom';
    return 'Ótimo';
  };

  const getClassificationColor = (score) => {
    if (score < 20) return '#ef4444'; 
    if (score < 40) return '#f97316'; 
    if (score < 70) return '#eab308'; 
    return '#22c55e'; 
  };

  const getClassificationClass = (score) => {
    if (score < 20) return 'text-red-500';
    if (score < 40) return 'text-orange-500';
    if (score < 70) return 'text-yellow-500';
    return 'text-green-600';
  };

  // Tela de carregamento
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ backgroundColor: '#4600e8' }}>
        <div className="text-center">
          <h1 className="text-8xl font-bold text-white mb-4 font-display" style={{ fontFamily: 'Kdam Thmor Pro, sans-serif' }}>JASS</h1>
          <p className="text-white/90 text-2xl mb-12 font-display" style={{ fontFamily: 'Kdam Thmor Pro, sans-serif' }}>Just a Sorting System</p>
          <div className="w-96 h-3 bg-white/20 rounded-full overflow-hidden mx-auto">
            <div 
              className="h-full bg-white rounded-full transition-all duration-500"
              style={{ width: `${loadingProgress}%` }}
            />
          </div>
          <p className="text-white/70 mt-4 text-sm">Carregando... {loadingProgress}%</p>
        </div>
      </div>
    );
  }

  const SmallGauge = ({ value, max, label, unit, type }) => {
    const percentage = (value / max) * 100;
    const rotation = (percentage * 180) / 100 - 90;
    
    const getColor = () => {
      if (type === 'temperature') {
        if (value < 60) return '#10b981';
        if (value < 80) return '#f59e0b';
        return '#ef4444';
      }
      return '#3b82f6';
    };

    return (
      <div className="flex flex-col items-center p-2">
        <div className="text-xs font-medium text-gray-600">{label}</div>
        <div className="relative w-20 h-10">
          <svg className="w-full h-full" viewBox="0 0 100 60">
            <path
              d="M 10 50 A 40 40 0 0 1 90 50"
              fill="none"
              stroke="#e5e7eb"
              strokeWidth="6"
              strokeLinecap="round"
            />
            <path
              d="M 10 50 A 40 40 0 0 1 90 50"
              fill="none"
              stroke={getColor()}
              strokeWidth="6"
              strokeLinecap="round"
              strokeDasharray={`${percentage * 1.26} 126`}
            />
            <line
              x1="50"
              y1="50"
              x2="50"
              y2="25"
              stroke="#374151"
              strokeWidth="2"
              strokeLinecap="round"
              transform={`rotate(${rotation} 50 50)`}
            />
            <circle cx="50" cy="50" r="2" fill="#374151" />
          </svg>
        </div>
        <div className="mt-2 text-center">
          <span className="text-sm font-bold text-gray-800">
            {Math.round(value)}{unit}
          </span>
        </div>
        <div className="flex justify-between w-full text-xs text-gray-400 mt-1">
          <span>0</span>
          <span>{max}</span>
        </div>
      </div>
    );
  };

  // Função para verificar se o motor tem problemas
  const hasMotorProblem = (motor) => {
    return motor.temperature > 85 || motor.temperature < 30 || 
           motor.velocity > 180 || motor.velocity < 50;
  };

  // ===== Componente 3D LEGADO (mantido) =====
  const Pallet3D = ({ expanded = false }) => {
    const mountRef = useRef(null);
    const sceneRef = useRef(null);
    const rendererRef = useRef(null);
    const frameRef = useRef(null);
    
    useEffect(() => {
      if (!mountRef.current) return;
      
      const script = document.createElement('script');
      script.src = 'https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js';
      script.async = true;
      
      script.onload = () => {
        if (!window.THREE) {
          console.error('Three.js não foi carregado corretamente. Tentando novamente...');
          setTimeout(() => {
            if (mountRef.current) {
              mountRef.current.innerHTML = '<div class="text-gray-500 text-center p-4">Carregando visualização 3D...</div>';
            }
          }, 100);
          return;
        }
        
        const THREE = window.THREE;
        const scene = new THREE.Scene();
        scene.background = new THREE.Color(0x2c3e50);
        
        const width = expanded ? window.innerWidth * 0.8 : 400;
        const height = expanded ? window.innerHeight * 0.7 : 250;
        const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 1000);
        camera.position.set(8, 6, 8);
        camera.lookAt(0, 0, 0);
        
        const renderer = new THREE.WebGLRenderer({ antialias: true });
        renderer.setSize(width, height);
        renderer.shadowMap.enabled = true;
        renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        
        if (mountRef.current) {
          mountRef.current.innerHTML = '';
          mountRef.current.appendChild(renderer.domElement);
        }
        
        const ambientLight = new THREE.AmbientLight(0xffffff, 0.6);
        scene.add(ambientLight);
        
        const directionalLight = new THREE.DirectionalLight(0xffffff, 0.8);
        directionalLight.position.set(10, 10, 5);
        directionalLight.castShadow = true;
        directionalLight.shadow.camera.left = -10;
        directionalLight.shadow.camera.right = 10;
        directionalLight.shadow.camera.top = 10;
        directionalLight.shadow.camera.bottom = -10;
        scene.add(directionalLight);
        
        const palletGroup = new THREE.Group();
        
        const palletGeometry = new THREE.BoxGeometry(4, 0.2, 4);
        const woodTexture = new THREE.MeshPhongMaterial({ 
          color: 0x8B4513,
          roughness: 0.8
        });
        const palletBase = new THREE.Mesh(palletGeometry, woodTexture);
        palletBase.position.y = -2;
        palletBase.receiveShadow = true;
        palletGroup.add(palletBase);
        
        const createSoapBag = (x, y, z, isDefective = false) => {
          const bagGroup = new THREE.Group();
          const bagGeometry = new THREE.BoxGeometry(0.8, 0.3, 0.6);
          const bagMaterial = new THREE.MeshPhongMaterial({
            color: isDefective ? 0x4169E1 : 0x0066CC,
          });
          const bag = new THREE.Mesh(bagGeometry, bagMaterial);
          bag.castShadow = true;
          bag.receiveShadow = true;
          const labelGeometry = new THREE.PlaneGeometry(0.7, 0.25);
          const labelMaterial = new THREE.MeshBasicMaterial({ color: 0xFFFFFF });
          const label = new THREE.Mesh(labelGeometry, labelMaterial);
          label.position.z = 0.31;
          const textGeometry = new THREE.PlaneGeometry(0.5, 0.1);
          const textMaterial = new THREE.MeshBasicMaterial({ color: 0xFF0000 });
          const text = new THREE.Mesh(textGeometry, textMaterial);
          text.position.z = 0.32;
          bagGroup.add(bag);
          bagGroup.add(label);
          bagGroup.add(text);
          bagGroup.position.set(x, y, z);
          return bagGroup;
        };
        
        const currentPallet = pallets[selectedPallet - 1];
        const quality = currentPallet ? getClassification(currentPallet.score) : 'Bom';
        
        if (quality === 'Ótimo') {
          for (let layer = 0; layer < 5; layer++) {
            for (let row = 0; row < 3; row++) {
              for (let col = 0; col < 3; col++) {
                const bag = createSoapBag(
                  col * 0.9 - 0.9,
                  layer * 0.35 - 1.6,
                  row * 0.7 - 0.7
                );
                palletGroup.add(bag);
              }
            }
          }
        } else if (quality === 'Bom') {
          for (let layer = 0; layer < 5; layer++) {
            for (let row = 0; row < 3; row++) {
              for (let col = 0; col < 3; col++) {
                const bag = createSoapBag(
                  col * 0.9 - 0.9 + (Math.random() - 0.5) * 0.1,
                  layer * 0.35 - 1.6,
                  row * 0.7 - 0.7 + (Math.random() - 0.5) * 0.1
                );
                if (Math.random() > 0.9) {
                  bag.rotation.y = (Math.random() - 0.5) * 0.2;
                }
                palletGroup.add(bag);
              }
            }
          }
        } else if (quality === 'Ruim') {
          for (let layer = 0; layer < 4; layer++) {
            for (let row = 0; row < 3; row++) {
              for (let col = 0; col < 3; col++) {
                if (Math.random() > 0.1) {
                  const bag = createSoapBag(
                    col * 0.9 - 0.9 + (Math.random() - 0.5) * 0.3,
                    layer * 0.35 - 1.6 + (Math.random() - 0.5) * 0.1,
                    row * 0.7 - 0.7 + (Math.random() - 0.5) * 0.3,
                    true
                  );
                  bag.rotation.y = (Math.random() - 0.5) * 0.4;
                  bag.rotation.z = (Math.random() - 0.5) * 0.2;
                  palletGroup.add(bag);
                }
              }
            }
          }
        } else {
          for (let i = 0; i < 20; i++) {
            const bag = createSoapBag(
              (Math.random() - 0.5) * 3,
              Math.random() * 2 - 1.8,
              (Math.random() - 0.5) * 3,
              true
            );
            bag.rotation.x = (Math.random() - 0.5) * Math.PI;
            bag.rotation.y = (Math.random() - 0.5) * Math.PI;
            bag.rotation.z = (Math.random() - 0.5) * Math.PI;
            palletGroup.add(bag);
          }
          palletGroup.rotation.z = 0.2;
        }
        
        scene.add(palletGroup);
        
        const floorGeometry = new THREE.PlaneGeometry(20, 20);
        const floorMaterial = new THREE.MeshPhongMaterial({ 
          color: 0x555555,
          side: THREE.DoubleSide
        });
        const floor = new THREE.Mesh(floorGeometry, floorMaterial);
        floor.rotation.x = -Math.PI / 2;
        floor.position.y = -2.2;
        floor.receiveShadow = true;
        scene.add(floor);
        
        const animate = () => {
          frameRef.current = requestAnimationFrame(animate);
          palletGroup.rotation.y += 0.005;
          renderer.render(scene, camera);
        };
        
        animate();
        
        sceneRef.current = scene;
        rendererRef.current = renderer;
      };
      
      document.head.appendChild(script);
      
      return () => {
        if (frameRef.current) cancelAnimationFrame(frameRef.current);
        if (rendererRef.current) rendererRef.current.dispose();
        if (mountRef.current) mountRef.current.innerHTML = '';
        script.remove();
      };
    }, [expanded, selectedPallet, pallets, getClassification]);
    
    return (
      <div 
        ref={mountRef}
        className={`${expanded ? 'w-full h-full' : 'w-full h-64'} bg-gradient-to-br from-gray-800 to-gray-900 rounded-lg flex items-center justify-center`}
      />
    );
  };

  const DashboardChart = () => {
    const chartData = [
      { label: 'Péssimo', count: pallets.filter(p => p.score < 20).length, color: '#ef4444' },
      { label: 'Ruim', count: pallets.filter(p => p.score >= 20 && p.score < 40).length, color: '#f97316' },
      { label: 'Bom', count: pallets.filter(p => p.score >= 40 && p.score < 70).length, color: '#eab308' },
      { label: 'Ótimo', count: pallets.filter(p => p.score >= 70).length, color: '#22c55e' }
    ];
    const maxCount = Math.max(...chartData.map(d => d.count));

    return (
      <div className="bg-white rounded-lg shadow-lg p-6">
        <h2 className="text-xl font-semibold mb-4 font-display">Organização Geral dos últimos Pallets</h2>
        <div className="h-64 flex items-end justify-around">
          {chartData.map((item, index) => (
            <div key={index} className="flex flex-col items-center flex-1">
              <div className="text-sm font-medium mb-2">{item.count}</div>
              <div 
                className="w-full max-w-24 rounded-t transition-all duration-500"
                style={{ 
                  height: `${(item.count / (maxCount || 1)) * 200}px`,
                  backgroundColor: item.color,
                  minHeight: '20px'
                }}
              />
              <div className="text-sm mt-2 font-medium">{item.label}</div>
            </div>
          ))}
        </div>
        <div className="flex justify-between text-xs text-gray-500 mt-4">
          <span>0</span>
          <span className="text-center">Quantidade de Pallets</span>
          <span>{maxCount * 2}</span>
        </div>
      </div>
    );
  };

        const LineChart = () => {
          // Permite funcionar tanto com a versão antiga (timestamps:string[])
          // quanto com a nova (ticks: Date[])
          const labels: string[] = (() => {
            // @ts-ignore
            if (historicalData.ticks) {
              // @ts-ignore
              return historicalData.ticks.map((d: Date) =>
                d.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
              );
            }
            // @ts-ignore
            return historicalData.timestamps || [];
          })();

          const series = {
            // @ts-ignore
            pessimo: historicalData.pessimo || [],
            // @ts-ignore
            ruim: historicalData.ruim || [],
            // @ts-ignore
            bom: historicalData.bom || [],
            // @ts-ignore
            otimo: historicalData.otimo || [],
          };

          const points = Math.max(
            labels.length,
            series.pessimo.length,
            series.ruim.length,
            series.bom.length,
            series.otimo.length
          );

          // ===== Layout e escalas
          const { ref: containerRef, width: containerWidth } = useMeasureWidth();

          // Área de plot maior
          const svgHeight = 420; // ↑ aumentamos a altura total
          const padding = { top: 56, right: 80, bottom: 64, left: 64 };

          // Passo horizontal por ponto — se houver muitos pontos, cria scroll
          const STEP_X = 100; // ↑ mais largo que antes para dar “respiro”
          const innerWidthNeeded = Math.max(0, (points - 1) * STEP_X);
          const innerWidthVisible = Math.max(640, containerWidth - padding.left - padding.right);
          const innerWidth = Math.max(innerWidthVisible, innerWidthNeeded);

          const innerHeight = svgHeight - (padding.top + padding.bottom);
          const svgWidth = padding.left + innerWidth + padding.right;

          // Limites Y dinâmicos (mínimo 6)
          const maxValue = Math.max(
            6,
            ...series.pessimo,
            ...series.ruim,
            ...series.bom,
            ...series.otimo
          );

          // Segurança para linhas/bolinhas ficarem 100% dentro
          const R = 4;           // raio dos pontos
          const S = 2;           // stroke das linhas
          const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

          // Escalas (com clamp que respeita margens internas + raio/stroke)
          const xMin = padding.left + R + S;
          const xMax = padding.left + innerWidth - (R + S);
          const yMin = padding.top + R + S;
          const yMax = padding.top + innerHeight - (R + S);

          const getX = (i: number) => {
            if (points <= 1) return clamp(padding.left, xMin, xMax);
            const raw = padding.left + (i / (points - 1)) * innerWidth;
            return clamp(raw, xMin, xMax);
            // Nada encosta na borda por causa do clamp
          };

          const getY = (v: number) => {
            const frac = (v / maxValue);
            const raw = padding.top + (innerHeight - frac * innerHeight);
            return clamp(raw, yMin, yMax);
          };

          const createPath = (data: number[]) =>
            data.map((v, i) => `${i === 0 ? 'M' : 'L'} ${getX(i)} ${getY(v)}`).join(' ');

          // Espaçamento de rótulos no eixo X para não poluir
          const labelStride = Math.max(1, Math.ceil(points / 10)); // ~10 labels máx.

          return (
            <div className="bg-white rounded-lg shadow-lg p-6 mt-4">
              <h2 className="text-xl font-semibold mb-4 font-display">
                Evolução Temporal dos Pallets - Tempo Real
              </h2>
              <p className="text-sm text-gray-600 mb-4">
                Monitoramento contínuo da qualidade dos pallets após processamento pelo Hexapod
              </p>

              {/* Container medido + scroll horizontal */}
              <div ref={containerRef} className="relative overflow-x-auto">
                <svg width={svgWidth} height={svgHeight}>
                  {/* Clip para impedir QUALQUER vazamento visual */}
                  <defs>
                    <clipPath id="plotArea">
                      <rect
                        x={padding.left}
                        y={padding.top}
                        width={innerWidth}
                        height={innerHeight}
                        rx="4"
                        ry="4"
                      />
                    </clipPath>
                  </defs>

                  {/* Grid horizontal + ticks Y */}
                  {Array.from({ length: 7 }).map((_, i) => (
                    <g key={`gh-${i}`}>
                      <line
                        x1={padding.left}
                        y1={getY(i)}
                        x2={padding.left + innerWidth}
                        y2={getY(i)}
                        stroke="#e5e7eb"
                        strokeWidth="1"
                        shapeRendering="crispEdges"
                      />
                      <text
                        x={padding.left - 10}
                        y={getY(i) + 4}
                        textAnchor="end"
                        className="text-xs fill-gray-500"
                      >
                        {i}
                      </text>
                    </g>
                  ))}

                  {/* Grid vertical + labels X (data + hora) */}
                  {Array.from({ length: points }).map((_, i) => (
                    <g key={`gv-${i}`}>
                      <line
                        x1={getX(i)}
                        y1={padding.top}
                        x2={getX(i)}
                        y2={padding.top + innerHeight}
                        stroke="#f1f5f9"
                        strokeWidth="1"
                        shapeRendering="crispEdges"
                      />
                      {i % labelStride === 0 && (
                        <text
                          x={getX(i)}
                          y={padding.top + innerHeight + 20}
                          textAnchor="middle"
                          className="text-[10px] fill-gray-600"
                        >
                          {labels[i] ?? ''}
                        </text>
                      )}
                    </g>
                  ))}

                  {/* Borda da área do plot (sutil) */}
                  <rect
                    x={padding.left}
                    y={padding.top}
                    width={innerWidth}
                    height={innerHeight}
                    fill="none"
                    stroke="#e2e8f0"
                    strokeWidth="1"
                    rx="6"
                    ry="6"
                  />

                  {/* SÉRIES (clipadas + com clamp => NADA sai do retângulo) */}
                  <g clipPath="url(#plotArea)">
                    <g>
                      <path
                        d={createPath(series.pessimo)}
                        fill="none"
                        stroke="#ef4444"
                        strokeWidth={S}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                      {series.pessimo.map((v, i) => (
                        <circle
                          key={`p-${i}`}
                          cx={getX(i)}
                          cy={getY(v)}
                          r={R}
                          fill="white"
                          stroke="#ef4444"
                          strokeWidth={S}
                        />
                      ))}
                    </g>

                    <g>
                      <path
                        d={createPath(series.ruim)}
                        fill="none"
                        stroke="#f97316"
                        strokeWidth={S}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                      {series.ruim.map((v, i) => (
                        <circle
                          key={`r-${i}`}
                          cx={getX(i)}
                          cy={getY(v)}
                          r={R}
                          fill="white"
                          stroke="#f97316"
                          strokeWidth={S}
                        />
                      ))}
                    </g>

                    <g>
                      <path
                        d={createPath(series.bom)}
                        fill="none"
                        stroke="#eab308"
                        strokeWidth={S}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                      {series.bom.map((v, i) => (
                        <circle
                          key={`b-${i}`}
                          cx={getX(i)}
                          cy={getY(v)}
                          r={R}
                          fill="white"
                          stroke="#eab308"
                          strokeWidth={S}
                        />
                      ))}
                    </g>

                    <g>
                      <path
                        d={createPath(series.otimo)}
                        fill="none"
                        stroke="#22c55e"
                        strokeWidth={S}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                      {series.otimo.map((v, i) => (
                        <circle
                          key={`o-${i}`}
                          cx={getX(i)}
                          cy={getY(v)}
                          r={R}
                          fill="white"
                          stroke="#22c55e"
                          strokeWidth={S}
                        />
                      ))}
                    </g>
                  </g>
                </svg>
              </div>

              {/* Legenda */}
              <div className="flex items-center justify-center gap-6 mt-4">
                <div className="flex items-center gap-2"><div className="w-4 h-0.5 bg-red-500" /><span className="text-sm text-gray-600">Péssimo</span></div>
                <div className="flex items-center gap-2"><div className="w-4 h-0.5 bg-orange-500" /><span className="text-sm text-gray-600">Ruim</span></div>
                <div className="flex items-center gap-2"><div className="w-4 h-0.5 bg-yellow-500" /><span className="text-sm text-gray-600">Bom</span></div>
                <div className="flex items-center gap-2"><div className="w-4 h-0.5 bg-green-500" /><span className="text-sm text-gray-600">Ótimo</span></div>
              </div>

              <div className="flex justify-between text-xs text-gray-500 mt-2">
                <span>Quantidade de Pallets Processados</span>
                <span>Tempo (intervalos de 30 minutos)</span>
              </div>
            </div>
          );
        };
  return (
    <>
      <style>{`
        @keyframes fastBlink {
          0%, 50% { opacity: 1; }
          25%, 75% { opacity: 0; }
        }
      `}</style>
      <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <div className="bg-white shadow-sm border-b">
        <div className="px-4 py-3">
          <div className="flex items-center justify-between">
            <h1 className="text-2xl font-extrabold font-display" style={{ color: '#4600e8', fontFamily: 'Kdam Thmor Pro, sans-serif' }}>JASS</h1>
            <div className="flex items-center gap-4">
              <button 
                onClick={() => setShowDataConfig(true)}
                className="p-2 rounded hover:bg-gray-100 transition-colors"
              >
                <Database className="w-5 h-5 text-gray-600" />
              </button>
              
              {/* Notificações */}
              {/* Notificações */}
            <div className="relative">
              <button
                ref={notifButtonRef}
                onClick={() => setShowNotifications((v) => !v)}
                className="p-2 rounded hover:bg-gray-100 transition-colors relative"
              >
                <Bell className="w-5 h-5 text-gray-600" />
                {unreadNotifications > 0 && (
                  <span
                    className="absolute -top-1 -right-1 text-white text-xs rounded-full w-5 h-5 flex items-center justify-center"
                    style={{ backgroundColor: '#4600e8' }}
                  >
                    {unreadNotifications}
                  </span>
                )}
              </button>

              {showNotifications && (
                <div
                  ref={notifPanelRef}
                  className="absolute right-0 top-12 w-80 bg-white shadow-xl rounded-lg border z-50"
                  style={{ height: '400px' }}
                >
                  <div className="h-full flex flex-col">
                    <div className="p-4 border-b bg-gray-50 flex-shrink-0">
                      <h3 className="font-semibold">Notificações do Sistema</h3>
                      <p className="text-xs text-gray-600 mt-1">Alertas do Hexapod e linha de produção</p>
                    </div>

                    <div className="flex-1 overflow-y-auto min-h-0">
                      {notifications.length === 0 ? (
                        <div className="p-4 text-center text-gray-500 text-sm">
                          Nenhuma notificação
                        </div>
                      ) : (
                        notifications.map((notif) => (
                          <div
                            key={notif.id}
                            onClick={() => handleNotificationClick(notif)}
                            className={`p-3 border-b hover:bg-gray-50 cursor-pointer transition-colors ${
                              !notif.read ? 'bg-purple-50' : ''
                            }`}
                          >
                            <div className="flex items-start gap-2">
                              <div
                                className={`w-2 h-2 rounded-full mt-1.5 flex-shrink-0 ${
                                  !notif.read ? 'animate-pulse' : 'bg-gray-400'
                                }`}
                                style={{ backgroundColor: !notif.read ? '#4600e8' : undefined }}
                              />
                              <div className="flex-1 min-w-0">
                                <p
                                  className={`text-sm break-words ${
                                    !notif.read ? 'font-medium' : 'text-gray-600'
                                  }`}
                                  style={{ color: !notif.read ? '#4600e8' : undefined }}
                                >
                                  {notif.text}
                                </p>
                                <p className="text-xs text-gray-400 mt-1">
                                  {notif.time.toLocaleTimeString('pt-BR')}
                                </p>
                              </div>
                            </div>
                          </div>
                        ))
                      )}
                    </div>

                    <div className="p-2 bg-gray-50 border-t flex-shrink-0">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();      // <-- evita fechar ao limpar
                          clearAllNotifications();
                        }}
                        className="text-xs text-gray-500 hover:text-gray-700 w-full text-center"
                      >
                        Limpar todas as notificações
                      </button>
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
            <button 
              onClick={() => setActiveTab('dashboard')}
              className={`pb-2 text-sm font-medium border-b-2 transition-colors ${
                activeTab === 'dashboard' 
                  ? 'border-current' 
                  : 'text-gray-600 border-transparent hover:text-gray-800'
              }`}
              style={{ color: activeTab === 'dashboard' ? '#4600e8' : undefined }}
            >
              Dashboard
            </button>
            <button 
              onClick={() => setActiveTab('analise')}
              className={`pb-2 text-sm font-medium border-b-2 transition-colors ${
                activeTab === 'analise' 
                  ? 'border-current' 
                  : 'text-gray-600 border-transparent hover:text-gray-800'
              }`}
              style={{ color: activeTab === 'analise' ? '#4600e8' : undefined }}
            >
              Análise de pallet
            </button>
            <button 
              onClick={() => setActiveTab('sistema')}
              className={`pb-2 text-sm font-medium border-b-2 transition-colors ${
                activeTab === 'sistema' 
                  ? 'border-current' 
                  : 'text-gray-600 border-transparent hover:text-gray-800'
              }`}
              style={{ color: activeTab === 'sistema' ? '#4600e8' : undefined }}
            >
              Sistema
            </button>
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="p-4">
        {/* Dashboard */}
        {activeTab === 'dashboard' && (
          <div className="max-w-6xl mx-auto">
            <DashboardChart />
            <LineChart />
          </div>
        )}

        {/* Análise de Pallet */}
        {activeTab === 'analise' && (
          <div className="flex gap-4 h-[calc(100vh-120px)]">
            {/* Índice de Pallets */}
            <div className="w-80 bg-white rounded-lg shadow-sm p-4 flex flex-col" style={{ height: 'calc(100vh - 140px)' }}>
              <h3 className="font-semibold mb-3 flex-shrink-0 font-display">Índice de Pallets</h3>
              
              {/* Barra de pesquisa e filtros */}
              <div className="mb-3 space-y-2 flex-shrink-0">
                <div className="flex gap-2">
                  <input
                    type="text"
                    placeholder="Pesquisar pallet..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="flex-1 px-3 py-2 border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
                  />
                  <button
                    onClick={() => setShowFilters(!showFilters)}
                    className={`p-2 rounded-lg border transition-colors ${showFilters ? 'bg-gray-100' : 'hover:bg-gray-50'}`}
                  >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 4a1 1 0 011-1h16a1 1 0 011 1v2.586a1 1 0 01-.293.707l-6.414 6.414a1 1 0 00-.293.707V17l-4 4v-6.586a1 1 0 00-.293-.707L3.293 7.293A1 1 0 013 6.586V4z" />
                    </svg>
                  </button>
                </div>
                
                {/* Filtros expandidos */}
                {showFilters && (
                  <div className="p-3 border rounded-lg bg-gray-50 space-y-3 flex-shrink-0">
                    <div>
                      <p className="text-xs font-medium mb-2">Tipo de pesquisa:</p>
                      <div className="space-y-1">
                        <label className="flex items-center text-xs">
                          <input
                            type="radio"
                            name="searchType"
                            value="all"
                            checked={searchType === 'all'}
                            onChange={(e) => setSearchType(e.target.value)}
                            className="mr-2"
                          />
                          Todos
                        </label>
                        <label className="flex items-center text-xs">
                          <input
                            type="radio"
                            name="searchType"
                            value="number"
                            checked={searchType === 'number'}
                            onChange={(e) => setSearchType(e.target.value)}
                            className="mr-2"
                          />
                          Número do pallet
                        </label>
                        <label className="flex items-center text-xs">
                          <input
                            type="radio"
                            name="searchType"
                            value="datetime"
                            checked={searchType === 'datetime'}
                            onChange={(e) => setSearchType(e.target.value)}
                            className="mr-2"
                          />
                          Data e hora
                        </label>
                      </div>
                    </div>
                    
                    <div>
                      <p className="text-xs font-medium mb-2">Qualidade:</p>
                      <div className="space-y-1">
                        {['Péssimo', 'Ruim', 'Bom', 'Ótimo'].map(quality => (
                          <label key={quality} className="flex items-center text-xs">
                            <input
                              type="checkbox"
                              checked={qualityFilter.indexOf(quality) !== -1}
                              onChange={(e) => {
                                if (e.target.checked) {
                                  setQualityFilter([...qualityFilter, quality]);
                                } else {
                                  setQualityFilter(qualityFilter.filter(q => q !== quality));
                                }
                              }}
                              className="mr-2"
                            />
                            {quality}
                          </label>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </div>
              
              {/* Lista de pallets scrollável */}
              <div className="flex-1 overflow-y-auto min-h-0" style={{ maxHeight: 'calc(100% - 120px)' }}>
                <div className="space-y-2 pr-2">
                  {[...pallets]
                    .sort((a, b) => b.id - a.id)
                    .filter(pallet => {
                      if (searchTerm) {
                        const palletIdStr = String(pallet.id);
                        const dateStr = pallet.timestamp.toLocaleString('pt-BR');
                        if (searchType === 'number') {
                          return palletIdStr.indexOf(searchTerm) !== -1;
                        } else if (searchType === 'datetime') {
                          return dateStr.indexOf(searchTerm) !== -1;
                        } else {
                          return palletIdStr.indexOf(searchTerm) !== -1 || dateStr.indexOf(searchTerm) !== -1;
                        }
                      }
                      if (qualityFilter.length > 0) {
                        const classification = getClassification(pallet.score);
                        return qualityFilter.indexOf(classification) !== -1;
                      }
                      return true;
                    })
                    .map(pallet => (
                    <button
                      key={pallet.id}
                      onClick={() => setSelectedPallet(pallet.id)}
                      className={`w-full text-left p-3 rounded-lg transition-colors ${
                        selectedPallet === pallet.id ? 'bg-purple-100' : 'hover:bg-gray-50'
                      }`}
                      style={{ backgroundColor: selectedPallet === pallet.id ? '#4600e820' : undefined }}
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex-1">
                          <span className={`font-medium ${getClassificationClass(pallet.score)}`}>
                            Pallet {pallet.id}
                          </span>
                          <div className="text-xs text-gray-500 mt-1">
                            {pallet.problems.length} problema{pallet.problems.length !== 1 ? 's' : ''}
                          </div>
                          <div className="text-xs text-gray-400 mt-1">
                            {pallet.timestamp.toLocaleString('pt-BR')}
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-bold">{pallet.score}</span>
                          <div 
                            className="w-2 h-2 rounded-full"
                            style={{ backgroundColor: getClassificationColor(pallet.score) }}
                          />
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
                <button 
                  onClick={() => setSelectedPallet(Math.max(1, selectedPallet - 1))}
                  className="p-2 rounded hover:bg-gray-100 flex items-center gap-1"
                >
                  <ChevronLeft className="w-5 h-5" />
                  <span className="text-sm">Anterior</span>
                </button>
                
                <h2 className="text-xl font-semibold font-display">Pallet {selectedPallet}</h2>
                
                <button 
                  onClick={() => setSelectedPallet(Math.min(pallets.length, selectedPallet + 1))}
                  className="p-2 rounded hover:bg-gray-100 flex items-center gap-1"
                >
                  <span className="text-sm">Próximo</span>
                  <ChevronRight className="w-5 h-5" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto">
                <div className="grid grid-cols-2 gap-6">
                  <div>
                    <div className="flex items-center justify-between mb-4">
                      <h3 className="font-medium font-display">Expandir visualização</h3>
                      <button 
                        onClick={() => setShowExpanded3D(true)}
                        className="hover:opacity-80 text-sm font-medium"
                        style={{ color: '#4600e8' }}
                      >
                        Expandir
                      </button>
                    </div>

                    {/* Antigo: <Pallet3D /> */}
                    {/* <Pallet3D /> */}
                    <Pallet3DModel
                      score={pallets[selectedPallet - 1]?.score ?? 0}
                      expanded={false}
                      title={`Pallet ${selectedPallet}`}
                    />
                  </div>

                  <div>
                    <div className="flex items-center gap-2 mb-4">
                      <AlertTriangle className="w-5 h-5 text-red-500" />
                      <h3 className="font-medium font-display">Problemas</h3>
                    </div>
                    <div className="space-y-2">
                      {pallets[selectedPallet - 1]?.problems.map((problem, index) => (
                        <div key={index} className="flex items-start gap-2">
                          <div className="w-1.5 h-1.5 rounded-full bg-red-500 mt-1.5"></div>
                          <p className="text-sm text-gray-700">{problem}</p>
                        </div>
                      )) || <p className="text-sm text-green-600">Nenhum problema detectado</p>}
                    </div>
                  </div>
                </div>

                <div className="mt-6 pt-6 border-t">
                  <div className="grid grid-cols-3 gap-4 text-center">
                    <div>
                      <p className="text-sm text-gray-500">Problemas:</p>
                      <p className="text-lg font-semibold">{pallets[selectedPallet - 1]?.problems.length || 0}</p>
                    </div>
                    <div>
                      <p className="text-sm text-gray-500">Nota de qualidade de organização:</p>
                      <p className={`text-lg font-bold ${getClassificationClass(pallets[selectedPallet - 1]?.score || 0)}`}>
                        {pallets[selectedPallet - 1]?.score} = {getClassification(pallets[selectedPallet - 1]?.score || 0)}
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
                    <p className="text-lg font-semibold">{pallets[selectedPallet - 1]?.timestamp.toLocaleString('pt-BR')}</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Sistema */}
        {activeTab === 'sistema' && (
          <div className="max-w-7xl mx-auto">
            <h2 className="text-xl font-semibold text-center mb-2 font-display">Monitoramento do Hexapod - Plataforma Stewart</h2>
            <p className="text-sm text-gray-600 text-center mb-4">
              Sistema de uniformização de densidade dos sacos de sabão em pó
            </p>
            
            <div className="grid grid-cols-3 gap-3">
              {motors.map(motor => (
                <div key={motor.id} className="bg-white rounded-lg shadow-sm border p-3">
                  <div className="flex items-center justify-center gap-2 mb-2">
                    <div 
                      className={`w-3 h-3 rounded-full ${hasMotorProblem(motor) ? 'bg-red-500' : 'bg-gray-600'}`}
                      style={{ animation: hasMotorProblem(motor) ? 'fastBlink 0.3s infinite' : 'none' }}
                    />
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
                <div className="flex items-center gap-2">
                  <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse"></div>
                  <span className="text-sm text-gray-700">Hexapod Operacional - Uniformizando Pallets</span>
                </div>
                <div className="text-xs text-gray-500">
                  Última atualização: {new Date().toLocaleTimeString('pt-BR')}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Modal 3D Expandido */}
      {showExpanded3D && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-8">
          <div className="bg-white rounded-lg p-6 relative w-full h-full max-w-[90vw] max-h-[90vh]">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold font-display">Modelo 3D</h3>
              <button onClick={() => setShowExpanded3D(false)} className="p-1 hover:bg-gray-100 rounded">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex items-center justify-center h-[calc(100%-60px)]">
              <Pallet3DModel
                score={pallets[selectedPallet - 1]?.score ?? 0}
                expanded={true}
                title={`Pallet ${selectedPallet}`}
              />
            </div>
          </div>
        </div>
      )}

      {/* Modal Configurar Dados (ATUALIZADO) */}
      {showDataConfig && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 w-full max-w-xl max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-6">
              <h3 className="text-lg font-semibold font-display">Configurar Dados</h3>
              <button onClick={() => setShowDataConfig(false)} className="p-1 hover:bg-gray-100 rounded">
                <X className="w-5 h-5" />
              </button>
            </div>
            
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium mb-2">Fonte de Dados</label>
                <div className="space-y-2">
                  <label className="flex items-center">
                    <input 
                      type="radio" 
                      name="dataSource" 
                      value="api"
                      checked={dataSource === 'api'}
                      onChange={(e) => setDataSource(e.target.value)}
                      className="mr-2"
                    />
                    <span>API/Tempo Real</span>
                  </label>
                  <label className="flex items-center">
                    <input 
                      type="radio" 
                      name="dataSource" 
                      value="manual"
                      checked={dataSource === 'manual'}
                      onChange={(e) => {
                        setDataSource(e.target.value);
                        prefillManualFromCurrent();
                      }}
                      className="mr-2"
                    />
                    <span>Dados Manuais</span>
                  </label>
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium mb-2">Endpoint Python</label>
                <input 
                  type="text"
                  value={apiEndpoint}
                  onChange={(e) => setApiEndpoint(e.target.value)}
                  className="w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500"
                  placeholder="http://localhost:8000/api/data"
                />
              </div>

              <div>
                <label className="block text-sm font-medium mb-2">Intervalo de Atualização (ms)</label>
                <input 
                  type="number"
                  value={updateInterval}
                  onChange={(e) => setUpdateInterval(Number(e.target.value))}
                  className="w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500"
                  placeholder="2000"
                />
              </div>

              <label className="flex items-center">
                <input 
                  type="checkbox"
                  checked={realTimeEnabled}
                  onChange={(e) => setRealTimeEnabled(e.target.checked)}
                  className="mr-2"
                  disabled={dataSource === 'manual'}
                />
                <span className={`text-sm ${dataSource === 'manual' ? 'text-gray-400' : ''}`}>Dados em tempo real</span>
              </label>

              {/* SEÇÃO DE DADOS MANUAIS */}
              {dataSource === 'manual' && (
                <div className="mt-6 space-y-4">
                  <h4 className="text-base font-semibold border-t pt-4">Inserir Dados Manuais</h4>

                  <div>
                    <label className="block text-sm font-medium mb-1">ID do Pallet</label>
                    <input
                      type="number"
                      value={manualData.palletId}
                      onChange={(e) => setManualData(s => ({ ...s, palletId: e.target.value }))}
                      className="w-full px-3 py-2 border rounded-lg"
                      placeholder="ex: 11"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium mb-1">Nota (0-100)</label>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={manualData.score}
                      onChange={(e) => setManualData(s => ({ ...s, score: e.target.value }))}
                      className="w-full px-3 py-2 border rounded-lg"
                      placeholder="ex: 75"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium mb-1">Problemas (separados por vírgula)</label>
                    <textarea
                      rows={3}
                      value={manualData.problemsText}
                      onChange={(e) => setManualData(s => ({ ...s, problemsText: e.target.value }))}
                      className="w-full px-3 py-2 border rounded-lg"
                      placeholder="Irregularidade, Densidade irregular"
                    />
                  </div>

                  <div className="space-y-4">
                    {Array.from({ length: 6 }).map((_, i) => (
                      <div key={i} className="border-t pt-4">
                        <p className="text-sm font-semibold mb-2">Motor {i + 1}</p>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-xs font-medium mb-1">Velocidade (RPM)</label>
                            <input
                              type="number"
                              value={manualData.motors[i]?.velocity ?? ''}
                              onChange={(e) => handleManualMotorChange(i, 'velocity', e.target.value)}
                              className="w-full px-3 py-2 border rounded-lg"
                              placeholder="ex: 150"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-medium mb-1">Temperatura (°C)</label>
                            <input
                              type="number"
                              value={manualData.motors[i]?.temperature ?? ''}
                              onChange={(e) => handleManualMotorChange(i, 'temperature', e.target.value)}
                              className="w-full px-3 py-2 border rounded-lg"
                              placeholder="ex: 70"
                            />
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="flex gap-3 mt-6">
              <button 
                onClick={() => setShowDataConfig(false)}
                className="flex-1 px-4 py-2 bg-gray-200 text-gray-800 rounded-lg hover:bg-gray-300 transition-colors"
              >
                Cancelar
              </button>
              <button 
                onClick={() => {
                  if (dataSource === 'manual') {
                    applyManualData();
                  } else {
                    setShowDataConfig(false);
                    addNotification('Configurações atualizadas');
                  }
                }}
                className="flex-1 px-4 py-2 text-white rounded-lg hover:opacity-90 transition-opacity"
                style={{ backgroundColor: '#4600e8' }}
              >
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
